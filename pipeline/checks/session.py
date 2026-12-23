"""Compares a packed session with the official result, which is always right."""

import re
from collections import Counter, defaultdict
from itertools import pairwise

from ..pack import CLOCK_ERROR_MS, SECTOR_ERROR_MS, nearest_penalty
from .report import Check

CANCELLED_PENALTIES = {(2023, "saudi-arabian", "ALO"), (2025, "australian", "ANT")}
"""Announced in the race and cancelled by the stewards afterwards, which no source says. In the
official results Alonso is third and Antonelli fourth without them."""
UNPLACED = {(2023, "qatar", "sprint-qualifying", "SAR")}
"""Has a time, and no place because it is more than 107% of the best."""
UNTIMED = {
    (2023, "italian", "practice-2"): {"STR"},
    (2024, "japanese", "practice-2"): {"ZHO", "BOT", "ALB", "HUL", "SAI", "NOR", "OCO"},
    (2024, "belgian", "practice-3"): {"MAG"},
}
"""Drove a full lap, and the official result has no time for them. It is not a hole. In the two wet
sessions of 2024 their places are not in the order of those laps either. Stroll's car stopped
seconds after the line, and the second source has him on that lap for 19 minutes."""
LOST_BEST = {(2021, "italian", "qualifying", "LEC", 1): (82_801, 81_219)}
"""His best lap in the file, and officially. The feed missed him at the line, so the lap with his
official best is inside the one before it."""
STOP_ERROR_MS = 500
STOP_GO = re.compile(r"(\d+) SECOND STOP.*PENALTY")


def check_session(file: dict) -> list[Check]:
    checks = [_entries(file), _laps_in_order(file), _sectors(file)]
    if file["kind"] in {"race", "sprint"}:
        return [
            *checks,
            _laps_completed(file),
            _gaps(file),
            _finishing_order(file),
            _official_order(file),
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
    raced = file["kind"] in {"race", "sprint"}
    # Outside a race, a driver who never sets a time gets no place. Verstappen in Australia 2026.
    driven = {lap["driver"] for lap in file["laps"] if raced or _is_timed(lap)}
    problems = [f"{d} has laps or a result but no entry" for d in (ranked | driven) - entered]
    where = file["year"], file["weekend"], file["session"]
    problems += [
        f"{d} has laps but no result" for d in driven - ranked if (*where, d) not in UNPLACED
    ]
    places = sorted(row["position"] for row in file["result"])
    if places != list(range(1, len(places) + 1)):
        problems.append(f"places are {places}")
    without = ", ".join(sorted({lap["driver"] for lap in file["laps"]} - ranked))
    note = f"{len(ranked)} drivers" + (f", no time and no place: {without}" if without else "")
    return Check("everyone who drove is in the result", tuple(problems), note)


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


def _official_order(file: dict) -> Check:
    """The official times must agree with the official places, for lapped cars too."""
    timed = [row for row in file["result"] if row["timeMs"] is not None]
    problems = [
        f"{behind['driver']} is behind {ahead['driver']}, who took longer"
        for ahead, behind in pairwise(timed)
        if behind["lapsCompleted"] == ahead["lapsCompleted"] and behind["timeMs"] < ahead["timeMs"]
    ]
    return Check("official times are in order", tuple(problems), f"{len(timed)} times")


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
    """A penalty announced during the race must be served, replaced or in the result."""
    owed: dict[str, list[tuple[int, int | None]]] = defaultdict(list)
    reported: Counter[str] = Counter()
    for notice in file["notices"]:
        text = notice["text"]
        if len(notice["drivers"]) != 1:
            continue
        driver = notice["drivers"][0]
        penalties = owed[driver]
        served = "PENALTY SERVED" in text
        if "FAILING TO SERVE TIME PENALTY" in text and not served:
            # A penalty that was not served correctly is replaced by this one. When the stewards
            # find that it was served after all, there is nothing more to it. It is the one that was
            # reported as served, if any, and else the oldest.
            is_settled = "PENALTY FOR CAR" in text or "NO FURTHER INVESTIGATION" in text
            if is_settled and reported[driver]:
                reported[driver] -= 1
            elif is_settled and penalties:
                penalties.pop(0)
        if "DRIVE THROUGH PENALTY" in text:
            continue
        if "SECOND TIME PENALTY" in text:
            seconds = int(text.split(" SECOND TIME PENALTY")[0].split()[-1])
            if not served:
                penalties.append((seconds, notice["timeMs"]))
            elif found := [penalty for penalty in penalties if penalty[0] == seconds]:
                penalties.remove(found[0])
                reported[driver] += 1
    announced_s = {driver: sum(s for s, _ in penalties) for driver, penalties in owed.items()}
    if not any("PENALTY SERVED" in notice["text"] for notice in file["notices"]):
        owed = _without_served_in_the_pits(file, owed)
    by_clock = [
        f"{driver} {seconds - left} s"
        for driver, seconds in announced_s.items()
        if (left := sum(s for s, _ in owed[driver])) < seconds
    ]
    problems, silent = [], []
    for row in file["result"]:
        if row["penaltyMs"] is None:
            continue
        if (file["year"], file["weekend"], row["driver"]) in CANCELLED_PENALTIES:
            continue
        announced = sum(seconds for seconds, _ in owed.get(row["driver"], [])) * 1000
        if announced > row["penaltyMs"]:
            problems.append(
                f"{row['driver']} still owed {announced} ms, result has {row['penaltyMs']}"
            )
        elif announced < row["penaltyMs"]:
            silent.append(f"{row['driver']} +{row['penaltyMs'] - announced} ms")
    notes = {"served by the clock": by_clock, "decided after the race": silent}
    note = "; ".join(f"{what}: {', '.join(cases)}" for what, cases in notes.items() if cases)
    return Check("announced penalties are in the result", tuple(problems), note)


def _without_served_in_the_pits(
    file: dict, owed: dict[str, list[tuple[int, int | None]]]
) -> dict[str, list[tuple[int, int | None]]]:
    """Until 2024 nobody announced that a penalty was served. The clock tells: it is served at the
    next stop, which takes that much longer than a quick one. Waiting for a restart is no stop."""
    laps = _by_driver(file)
    red = [(i["startMs"], i["endMs"]) for i in file["intervals"] if i["state"] == "red"]
    stops = {
        driver: [
            (lap["pitInMs"], after["pitOutMs"] - lap["pitInMs"], not _has_same_tyres(lap, after))
            for lap, after in pairwise(driven)
            if None not in (lap["pitInMs"], after["pitOutMs"])
            and not any(start < after["pitOutMs"] and lap["pitInMs"] < end for start, end in red)
        ]
        for driver, driven in laps.items()
    }
    stop_go = [
        (notice["drivers"], int(found[1]), notice["timeMs"])
        for notice in file["notices"]
        if (found := STOP_GO.search(notice["text"])) and notice["timeMs"] is not None
    ]
    # Without new tyres the car only drove through, behind the safety car or as a penalty. In a
    # sprint often nobody changes them.
    took = [(has_new_tyres, ms) for cars in stops.values() for _, ms, has_new_tyres in cars]
    times = sorted([ms for is_stop, ms in took if is_stop] or [ms for _, ms in took])
    if not times:
        return owed
    quick = times[len(times) // 10]

    def is_served(driver: str, at_ms: int | None) -> bool:
        if at_ms is None:
            return False
        stop = next((stop for stop in stops.get(driver, []) if stop[0] > at_ms), None)
        if stop is None:
            return False
        before = [start for start, *_ in stops[driver] if start < stop[0]]
        at_this_stop = owed[driver] + [(s, at) for who, s, at in stop_go if who == [driver]]
        due = sum(
            seconds
            for seconds, announced in at_this_stop
            if announced is not None and max(before, default=0) < announced < stop[0]
        )
        return stop[1] - quick >= due * 1000 - STOP_ERROR_MS

    return {
        driver: [penalty for penalty in penalties if not is_served(driver, penalty[1])]
        for driver, penalties in owed.items()
    }


def _has_same_tyres(lap: dict, after: dict) -> bool:
    ages = (lap["tyreAgeLaps"], after["tyreAgeLaps"])
    return lap["tyre"] == after["tyre"] and None not in ages and ages[1] == ages[0] + 1


def _best_times(file: dict, bests) -> Check:
    laps = _by_driver(file)
    problems, compared = [], 0
    place = (file["year"], file["weekend"], file["session"])
    untimed = UNTIMED.get(place, set())
    for row in file["result"]:
        for segment, official in bests(row):
            times = [
                lap["timeMs"]
                for lap in laps.get(row["driver"], [])
                if lap["segment"] == segment and _is_timed(lap)
            ]
            ours = min(times, default=None)
            if official is None and row["driver"] in untimed:
                continue
            if (ours, official) == LOST_BEST.get((*place, row["driver"], segment)):
                continue
            compared += official is not None
            if ours != official:
                problems.append(f"{row['driver']} segment {segment}: {ours}, officially {official}")
    return Check("best laps match the official times", tuple(problems), f"{compared} times")


def _is_timed(lap: dict) -> bool:
    """Officially a lap has a time only if it was driven from line to line on the track.

    In practice and qualifying of 2026, 9 best laps began or ended in the pit lane, and none of them
    is in the official result. Of the other 2,539, all but 9 are.
    """
    ended_in_pits = None not in (lap["pitInMs"], lap["endMs"]) and lap["pitInMs"] < lap["endMs"]
    counts = lap["timeMs"] is not None and not lap["deleted"]
    return counts and lap["pitOutMs"] is None and not ended_in_pits


def _by_driver(file: dict) -> dict[str, list[dict]]:
    laps = defaultdict(list)
    for lap in file["laps"]:
        laps[lap["driver"]].append(lap)
    return dict(laps)
