"""Compares a packed session with the official result, which is always right."""

from collections import defaultdict
from itertools import pairwise

from ..pack import CLOCK_ERROR_MS, nearest_penalty
from .report import Check

SECTOR_ERROR_MS = 3


def check_session(file: dict) -> list[Check]:
    checks = [_entries(file), _laps_in_order(file), _sectors(file)]
    if file["kind"] in {"race", "sprint"}:
        return [
            *checks,
            _laps_completed(file),
            _gaps(file),
            _finishing_order(file),
            _clock_and_times(file),
            _positions(file),
            _penalties(file),
        ]
    if file["kind"] == "practice":
        return [*checks, _best_times(file, lambda row: [(None, row["bestMs"])])]
    return [*checks, _best_times(file, lambda row: list(enumerate(row["segmentsMs"], start=1)))]


def check_teams(file: dict, official_teams: dict[int, str]) -> Check:
    """`official_teams` maps car numbers to teams, from the official result."""
    problems = [
        f"{entry['driver']} is in {entry['team']}, officially {official_teams[entry['number']]}"
        for entry in file["entries"]
        if official_teams.get(entry["number"], entry["team"]) != entry["team"]
    ]
    return Check("teams match the official result", tuple(problems), f"{len(official_teams)} cars")


def _entries(file: dict) -> Check:
    entered = {entry["driver"] for entry in file["entries"]}
    ranked = {row["driver"] for row in file["result"]}
    driven = {lap["driver"] for lap in file["laps"]}
    problems = [f"{d} has laps or a result but no entry" for d in (ranked | driven) - entered]
    problems += [f"{d} has laps but no result" for d in driven - ranked]
    places = sorted(row["position"] for row in file["result"])
    if places != list(range(1, len(places) + 1)):
        problems.append(f"places are {places}")
    return Check("everyone who drove is in the result", tuple(problems), f"{len(ranked)} drivers")


def _laps_in_order(file: dict) -> Check:
    problems = []
    for driver, laps in _by_driver(file).items():
        if [lap["lap"] for lap in laps] != list(range(1, len(laps) + 1)):
            problems.append(f"{driver} has laps {[lap['lap'] for lap in laps]}")
        for lap in laps:
            if None not in (lap["startMs"], lap["endMs"]) and lap["endMs"] <= lap["startMs"]:
                problems.append(f"{driver} lap {lap['lap']} ends before it starts")
        for lap, following in pairwise(laps):
            if None in (lap["endMs"], following["startMs"]):
                continue
            if following["startMs"] < lap["endMs"]:
                problems.append(f"{driver} lap {following['lap']} starts before the last one ends")
    return Check("laps follow each other", tuple(problems), f"{len(file['laps'])} laps")


def _sectors(file: dict) -> Check:
    full = [
        lap for lap in file["laps"] if lap["timeMs"] is not None and None not in lap["sectorsMs"]
    ]
    off = [
        f"{lap['driver']} lap {lap['lap']}: {sum(lap['sectorsMs'])} against {lap['timeMs']}"
        for lap in full
        if abs(sum(lap["sectorsMs"]) - lap["timeMs"]) > SECTOR_ERROR_MS
    ]
    return Check("sectors add up to the lap", tuple(off), f"{len(full)} laps with every sector")


def _laps_completed(file: dict) -> Check:
    problems = []
    laps = _by_driver(file)
    for row in file["result"]:
        done = sum(lap["endMs"] is not None for lap in laps.get(row["driver"], []))
        if done != row["lapsCompleted"]:
            problems.append(f"{row['driver']} has {done} laps, officially {row['lapsCompleted']}")
    return Check("completed laps match the official count", tuple(problems))


def _gaps(file: dict) -> Check:
    """The lap clock must lead to the official race time once penalties are added."""
    problems, errors = [], []
    laps = _by_driver(file)
    timed = [row for row in file["result"] if row["timeMs"] is not None]
    for row in timed:
        last = laps[row["driver"]][row["lapsCompleted"] - 1]
        if last["endMs"] is None:
            problems.append(f"{row['driver']} has an official time but no finish")
            continue
        added = row["timeMs"] - (last["endMs"] - file["lightsOutMs"])
        error = abs(added - nearest_penalty(added))
        errors.append(error)
        if error > CLOCK_ERROR_MS:
            problems.append(f"{row['driver']} is {error} ms from the official time")
    exact = sum(error == 0 for error in errors)
    note = f"{exact} of {len(timed)} exact, worst {max(errors)} ms"
    return Check("finish times match the official times", tuple(problems), note)


def _finishing_order(file: dict) -> Check:
    """The lap clock plus penalties must give the official order."""
    laps = _by_driver(file)
    ends = {
        row["driver"]: laps[row["driver"]][row["lapsCompleted"] - 1]["endMs"] + row["penaltyMs"]
        for row in file["result"]
        if row["roadGapMs"] is not None
    }
    ours = sorted(ends, key=lambda driver: ends[driver])
    problems = [
        f"place {place}: we have {got}, officially {right}"
        for place, (got, right) in enumerate(zip(ours, ends, strict=True), start=1)
        if got != right
    ]
    return Check("order on the winner's lap matches", tuple(problems), f"{len(ends)} cars")


def _clock_and_times(file: dict) -> Check:
    """Tests drivers whose clock is the live feed. For the rest it holds by construction."""
    timed = [
        lap for lap in file["laps"] if None not in (lap["timeMs"], lap["startMs"], lap["endMs"])
    ]
    off = [
        f"{lap['driver']} lap {lap['lap']}: {lap['endMs'] - lap['startMs']} on the clock, "
        f"lap time {lap['timeMs']}"
        for lap in timed
        if abs(lap["endMs"] - lap["startMs"] - lap["timeMs"]) > CLOCK_ERROR_MS
    ]
    return Check("lap times match the clock", tuple(off), f"{len(timed)} laps")


def _positions(file: dict) -> Check:
    """The clock must put cars in the order the source gives for every lap.

    The source mostly ranks cars by its own live feed, so this says little about a driver whose
    clock is that feed. It is a real test of the lap times added up.
    """
    on_lap = defaultdict(list)
    for lap in file["laps"]:
        if lap["position"] is not None and lap["endMs"] is not None:
            on_lap[lap["lap"]].append(lap)
    problems, compared = [], 0
    for number, laps in on_lap.items():
        shown = sorted(laps, key=lambda lap: lap["position"])
        for ahead, behind in pairwise(shown):
            compared += 1
            if ahead["position"] == behind["position"]:
                problems.append(f"lap {number}: two cars in place {ahead['position']}")
            elif ahead["endMs"] > behind["endMs"]:
                late = ahead["endMs"] - behind["endMs"]
                problems.append(
                    f"lap {number}: {ahead['driver']} is shown ahead of {behind['driver']} "
                    f"but crossed {late} ms later"
                )
    return Check("places match the clock on every lap", tuple(problems), f"{compared} pairs")


def _penalties(file: dict) -> Check:
    """A penalty announced during the race and never served must be in the result."""
    owed = defaultdict(int)
    for notice in file["notices"]:
        text = notice["text"]
        if "SECOND TIME PENALTY" not in text or len(notice["drivers"]) != 1:
            continue
        seconds = int(text.split(" SECOND TIME PENALTY")[0].split()[-1])
        owed[notice["drivers"][0]] += -seconds if "PENALTY SERVED" in text else seconds
    problems, silent = [], []
    for row in file["result"]:
        if row["penaltyMs"] is None:
            continue
        announced = owed[row["driver"]] * 1000
        if announced > row["penaltyMs"]:
            problems.append(
                f"{row['driver']} still owed {announced} ms, result has {row['penaltyMs']}"
            )
        elif announced < row["penaltyMs"]:
            silent.append(f"{row['driver']} +{row['penaltyMs'] - announced} ms")
    note = f"decided after the race: {', '.join(silent)}" if silent else ""
    return Check("announced penalties are in the result", tuple(problems), note)


def _best_times(file: dict, bests) -> Check:
    laps = _by_driver(file)
    problems, compared = [], 0
    for row in file["result"]:
        for segment, official in bests(row):
            times = [
                lap["timeMs"]
                for lap in laps.get(row["driver"], [])
                if lap["segment"] == segment and lap["timeMs"] is not None and not lap["deleted"]
            ]
            ours = min(times, default=None)
            compared += official is not None
            if ours != official:
                problems.append(f"{row['driver']} segment {segment}: {ours}, officially {official}")
    return Check("best laps match the official times", tuple(problems), f"{compared} times")


def _by_driver(file: dict) -> dict[str, list[dict]]:
    laps = defaultdict(list)
    for lap in file["laps"]:
        laps[lap["driver"]].append(lap)
    return dict(laps)
