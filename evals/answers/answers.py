"""A second calculation of every figure in docs/CALCULATIONS.md, to compare with the one in core.

Run from the repository root:
uv run --no-project --python 3.13 python evals/answers/answers.py
"""

import gzip
import json
from bisect import bisect_right
from itertools import accumulate, combinations, groupby, pairwise
from pathlib import Path

HERE = Path(__file__).parent
FIXTURES = HERE.parent / "fixtures"
QUALIFYING = "2026-sao-paulo-qualifying"
ALTERED = "2026-abu-dhabi-race"
SESSIONS = [
    "2026-abu-dhabi-race",
    "2026-mexico-city-race",
    "2018-bahrain-race",
    "2024-sao-paulo-race",
    "2026-singapore-sprint",
    QUALIFYING,
    "2026-abu-dhabi-practice-2",
]

ENOUGH_LAPS = 5
TOO_CLOSE_MS = 100
LONG_RUN_LAPS = 6
RACE_POINTS = [25, 18, 15, 12, 10, 8, 6, 4, 2, 1]
SPRINT_POINTS = [8, 7, 6, 5, 4, 3, 2, 1]
FASTEST_LAP_YEARS = range(2019, 2025)
NEUTRAL = {"red", "safety-car", "virtual-safety-car"}


def read(name):
    with gzip.open(FIXTURES / f"{name}.json.gz") as file:
        return json.load(file)


def read_session(name):
    session = read(f"{name}.session")
    return with_laps(session, session["laps"])


def with_laps(session, laps):
    """The session with these laps by (driver, lap), and every car's lap ends in time order."""
    ends = sorted((lap["endMs"], lap["driver"]) for lap in laps if lap["endMs"] is not None)
    return session | {"laps": {(lap["driver"], lap["lap"]): lap for lap in laps}, "ends": ends}


def altered(session, changes):
    """The session with single fields of single laps replaced."""
    laps = dict(session["laps"])
    for change in changes:
        key = change["driver"], change["lap"]
        laps[key] = laps[key] | {change["field"]: change["value"]}
    return with_laps(session, laps.values())


def plain(points):
    """Whole points as integers, so 25 is not written as 25.0."""
    return int(points) if points == int(points) else points


def median(values):
    ordered = sorted(values)
    middle = len(ordered) // 2
    if len(ordered) % 2:
        return ordered[middle]
    total = ordered[middle - 1] + ordered[middle]
    size = (abs(total) + 1) // 2  # halves away from zero, without floats
    return size if total >= 0 else -size


def leader(difference, when_positive, when_negative):
    return None if difference == 0 else when_positive if difference > 0 else when_negative


def laps_of(session, driver):
    return sorted(
        (lap for (d, _), lap in session["laps"].items() if d == driver), key=lambda lap: lap["lap"]
    )


def has_pit_time(lap):
    return lap["pitInMs"] is not None or lap["pitOutMs"] is not None


def finished(session, driver, number):
    lap = session["laps"].get((driver, number))
    return lap is not None and lap["endMs"] is not None


def in_red_flag_period(session, driver, number):
    """Whether the lap is red, or follows a red one up to and including the restart lap."""
    stopped = False
    for n in range(1, number + 1):
        lap = session["laps"].get((driver, n))
        track = set(lap["track"] or []) if lap else set()
        if "red" in track:
            stopped = True
        elif stopped and track and not track & NEUTRAL:
            stopped = False  # the restart lap: still in the period, but the last one
            if n == number:
                return True
    return stopped


def shared_laps(session, a, b):
    """The last lap both finished, 0 if there is none."""
    finished_laps = [
        [lap["lap"] for lap in laps_of(session, d) if lap["endMs"] is not None] for d in (a, b)
    ]
    return min(max(laps, default=0) for laps in finished_laps)


def why_not_clean(session, driver, number):
    """The reason a lap is left out, or None for a clean lap."""
    if not finished(session, driver, number):
        return "no-lap"
    lap = session["laps"][driver, number]
    checks = [
        ("start", number == 1),
        ("red-flag", in_red_flag_period(session, driver, number)),
        ("pit-lane", has_pit_time(lap)),
        ("not-green", lap["track"] != ["green"]),
        ("no-time", lap["timeMs"] is None),
    ]
    return next((reason for reason, applies in checks if applies), None)


def different_tyre(first, second):
    if None in (first["tyre"], second["tyre"], first["tyreAgeLaps"], second["tyreAgeLaps"]):
        return True
    return first["tyre"] != second["tyre"] or abs(first["tyreAgeLaps"] - second["tyreAgeLaps"]) > 3


def in_traffic(session, driver, number):
    """Whether another car crossed the line less than a second before this lap started."""
    own_end = session["laps"][driver, number - 1]["endMs"]
    ends = session["ends"]  # in time order, so only the last second before our own end is looked at
    recent = ends[
        bisect_right(ends, (own_end - 1000, "ZZZ")) : bisect_right(ends, (own_end, "ZZZ"))
    ]
    return any(other != driver for _, other in recent)


def split_laps(session, a, b, laps, rules=()):
    """The laps two drivers can be compared on, and the others with the reason."""
    used, left_out = [], []
    for number in range(laps[0], laps[1] + 1):
        reason = why_not_clean(session, a, number) or why_not_clean(session, b, number)
        if (
            not reason
            and "same-tyre" in rules
            and different_tyre(*(session["laps"][d, number] for d in (a, b)))
        ):
            reason = "different-tyre"
        if (
            not reason
            and "clear-air" in rules
            and any(in_traffic(session, d, number) for d in (a, b))
        ):
            reason = "traffic"
        used += [] if reason else [number]
        left_out += [[number, reason]] if reason else []
    return used, left_out


def pace_on(session, a, b, used):
    """Who was faster on these laps, or None when there are too few to tell."""
    if len(used) < ENOUGH_LAPS:
        return None
    laps = session["laps"]
    by = median([laps[a, n]["timeMs"] - laps[b, n]["timeMs"] for n in used])
    return {"faster": leader(by, b, a), "byMs": abs(by), "laps": len(used)}


def pace_on_own_laps(session, a, b, laps):
    times = [
        [
            session["laps"][driver, n]["timeMs"]
            for n in range(laps[0], laps[1] + 1)
            if why_not_clean(session, driver, n) is None
        ]
        for driver in (a, b)
    ]
    if min(map(len, times)) < ENOUGH_LAPS:
        return None
    by = median(times[0]) - median(times[1])
    return {"faster": leader(by, b, a), "byMs": abs(by)}


def verdict_of(pace, ways):
    if pace["byMs"] < TOO_CLOSE_MS:
        return "too-close"
    answers = [way for way in ways.values() if way is not None]
    if any(way["faster"] is None or way["faster"] != pace["faster"] for way in answers):
        return "changes"
    if ways["same-tyre"] is None:
        return "unknown"
    sizes = [pace["byMs"], *(way["byMs"] for way in answers)]
    apart = max(sizes) - min(sizes) > 200 and max(sizes) > 1.5 * min(sizes)
    return "size-changes" if apart else "holds"


def compare_pace(session, a, b, laps, rules):
    shared = shared_laps(session, a, b)
    if not shared:
        return {"found": False, "reason": "no-shared-laps", "used": [], "leftOut": []}
    laps = laps or [1, shared]
    used, left_out = split_laps(session, a, b, laps, rules)
    pace = pace_on(session, a, b, used)
    if pace is None:
        return {"found": False, "reason": "too-few-laps", "used": used, "leftOut": left_out}
    ways = {
        "same-laps": pace_on(session, a, b, split_laps(session, a, b, laps)[0]),
        "all-clean-laps": pace_on_own_laps(session, a, b, laps),
        "same-tyre": pace_on(session, a, b, split_laps(session, a, b, laps, ["same-tyre"])[0]),
    }
    return {
        "found": True,
        **pace,
        "used": used,
        "leftOut": left_out,
        "verdict": verdict_of(pace, ways),
        "ways": ways,
    }


def lead_ms(session, a, b, number):
    """Positive when a is ahead. None when either car has no known end of that lap."""
    if number == 0:
        return 0
    if not (finished(session, a, number) and finished(session, b, number)):
        return None
    return session["laps"][b, number]["endMs"] - session["laps"][a, number]["endMs"]


def gap_by_lap(session, a, b):
    """The lead at the end of every lap, without the laps on which either car saw a red flag."""
    leads = []
    for number in range(session["lapsPlanned"] + 1):
        laps = [session["laps"].get((driver, number)) for driver in (a, b)]
        red = any(lap and "red" in (lap["track"] or []) for lap in laps)
        leads.append(None if red else lead_ms(session, a, b, number))
    return leads


def order_after_lap(session, lap):
    def lap_row(result, number):
        """What is known of a lap. A lap the car completed can still be missing from the file."""
        unknown = {"position": None, "endMs": None, "track": None, "tyre": None}
        return session["laps"].get((result["driver"], number), unknown)

    def row_of(result, place, gap_ms, laps_down, tyre, is_out):
        return {
            "driver": result["driver"],
            "place": place,
            "gapMs": gap_ms,
            "lapsDown": laps_down,
            "tyre": tyre,
            "isOut": is_out,
        }

    results = sorted(session["result"], key=lambda r: r["position"])
    running = [(r, lap_row(r, lap)) for r in results if r["lapsCompleted"] >= lap]
    first = next((row for _, row in running if row["position"] == 1), None)

    def gap(row):
        if first is None or None in (row["endMs"], first["endMs"]):
            return None
        if "red" in [*(row["track"] or []), *(first["track"] or [])]:
            return None
        return row["endMs"] - first["endMs"]

    # A stable sort: cars without a known place stay last, in the order of the result.
    running.sort(key=lambda pair: (pair[1]["position"] is None, pair[1]["position"] or 0))
    rows = [row_of(r, row["position"], gap(row), 0, row["tyre"], False) for r, row in running]
    short = [r for r in results if r["lapsCompleted"] < lap]
    for r in (r for r in short if r["outcome"] == "finished"):
        completed = r["lapsCompleted"]
        tyre = lap_row(r, completed)["tyre"]
        rows.append(row_of(r, r["position"], None, lap - completed, tyre, False))
    return rows + [
        row_of(r, None, None, 0, None, True) for r in short if r["outcome"] != "finished"
    ]


def led_to_the_end_from(session):
    """The lap the winner took the lead for good, or None when the laps cannot tell."""
    winner = next(r for r in session["result"] if r["position"] == 1)

    def place(number):
        return session["laps"].get((winner["driver"], number), {"position": None})["position"]

    lap = winner["lapsCompleted"]
    if place(lap) != 1:
        return None
    while lap > 1 and place(lap - 1) == 1:
        lap -= 1
    return None if lap > 1 and place(lap - 1) is None else lap


def laps_behind_winner(session, driver):
    completed = {r["driver"]: r["lapsCompleted"] for r in session["result"]}
    winner = next(r["driver"] for r in session["result"] if r["position"] == 1)
    return completed[winner] - completed[driver]


def typical_pace(session, laps, rules):
    rows = []
    for driver in (r["driver"] for r in session["result"]):
        times = [
            session["laps"][driver, n]["timeMs"]
            for n in range(laps[0], laps[1] + 1)
            if why_not_clean(session, driver, n) is None
            and not ("clear-air" in rules and in_traffic(session, driver, n))
        ]
        if len(times) >= ENOUGH_LAPS:
            rows.append({"driver": driver, "medianMs": median(times), "laps": len(times)})
    rows.sort(key=lambda row: (row["medianMs"], row["driver"]))
    return [row | {"behindMs": row["medianMs"] - rows[0]["medianMs"]} for row in rows]


def phase_of(session, a, b, number):
    laps = [session["laps"][driver, number] for driver in (a, b)]
    track = {state for lap in laps for state in lap["track"]}
    checks = [
        ("red-flag", any(in_red_flag_period(session, driver, number) for driver in (a, b))),
        ("start", number == 1 or (number == 2 and track != {"green"})),
        ("pit-lane", any(has_pit_time(lap) for lap in laps)),
        ("safety-car", "safety-car" in track),
        ("virtual-safety-car", "virtual-safety-car" in track),
    ]
    return next((phase for phase, applies in checks if applies), "racing")


def explain_gap(session, a, b, laps):
    shared = shared_laps(session, a, b)
    if not shared:
        return {"found": False, "reason": "no-shared-laps"}
    first, last = laps or [1, shared]
    if last > shared:
        return {"found": False, "reason": "lap-not-reached"}
    leads = {n: lead_ms(session, a, b, n) for n in range(first - 1, last + 1)}
    if None in leads.values():
        return {"found": False, "reason": "no-clock"}
    phases = []
    for name, group in groupby(
        range(first, last + 1), lambda number: phase_of(session, a, b, number)
    ):
        numbers = list(group)
        gained = leads[numbers[-1]] - leads[numbers[0] - 1]
        pitted = [d for d in (a, b) if any(has_pit_time(session["laps"][d, n]) for n in numbers)]
        phases.append(
            {
                "phase": name,
                "from": numbers[0],
                "to": numbers[-1],
                "gainedBy": leader(gained, a, b),
                "gainedMs": abs(gained),
                "inPits": pitted if name == "pit-lane" else [],
            }
        )
    gained = leads[last] - leads[first - 1]
    return {
        "found": True,
        "ahead": leader(leads[last], a, b),
        "leadMs": abs(leads[last]),
        "gainedBy": leader(gained, a, b),
        "gainedMs": abs(gained),
        "phases": phases,
    }


def stops(session, driver):
    """Laps into the pits that are followed by a lap on another set of tyres, red flags aside."""

    def same_set(lap, following):
        ages = lap["tyreAgeLaps"], following["tyreAgeLaps"]
        return (
            lap["tyre"] == following["tyre"] is not None
            and None not in ages
            and ages[1] == ages[0] + 1
        )

    return [
        lap["lap"]
        for lap, following in pairwise(laps_of(session, driver))
        if lap["pitInMs"] is not None
        and "red" not in (lap["track"] or [])
        and not same_set(lap, following)
    ]


def tyre_sets(session, driver):
    """The laps on each set. An unknown age proves no change, and an unknown compound neither."""
    laps = laps_of(session, driver)
    known = [lap for lap in laps if lap["tyre"] is not None]
    if not known:
        return []
    sets = [{"from": laps[0]["lap"], "to": laps[-1]["lap"], "tyre": known[0]["tyre"]}]
    for lap, following in pairwise(known):
        ages = lap["tyreAgeLaps"], following["tyreAgeLaps"]
        regrown = None in ages or ages[1] - ages[0] == following["lap"] - lap["lap"]
        if lap["tyre"] != following["tyre"] or not regrown:
            # Laps without a known compound in between stay with the set before.
            sets[-1]["to"] = following["lap"] - 1
            sets.append(
                {"from": following["lap"], "to": laps[-1]["lap"], "tyre": following["tyre"]}
            )
    return sets


def tyres(session, driver):
    return [used["tyre"] for used in tyre_sets(session, driver)]


def get_facts(session, drivers):
    rows = []
    for result in (r for r in session["result"] if r["driver"] in drivers):
        driver = result["driver"]
        row = {"driver": driver, "place": result["position"]}
        if session["kind"] == "practice":
            row["bestMs"] = result["bestMs"]
        elif session["kind"] in ("qualifying", "sprint-qualifying"):
            row["segmentsMs"] = result["segmentsMs"]
        else:
            row |= {
                key: result[key] for key in ("grid", "outcome", "gapMs", "roadGapMs", "penaltyMs")
            }
            if result["position"] == 1:
                row |= {"gapMs": None, "roadGapMs": None}
            row |= {"laps": result["lapsCompleted"], "points": plain(result["points"])}
            row |= {"tyres": tyres(session, driver), "stops": stops(session, driver)}
        rows.append(row)
    if session["kind"] not in ("race", "sprint"):
        return {"rows": rows}
    second = next((r for r in session["result"] if r["position"] == 2), None)
    return {"rows": rows, "wonByMs": second and second["gapMs"]}


def standings_change(rows, name_key, extra):
    """Standings rows that change when `extra` points are added to some names."""
    before = [
        {
            "name": row[name_key],
            "points": row["points"],
            "place": place,
            "pointsWithout": row["points"] + extra.get(row[name_key], 0),
        }
        for place, row in enumerate(rows, 1)
    ]
    after = sorted(before, key=lambda row: -row["pointsWithout"])  # stable: ties keep their order
    for place, row in enumerate(after, 1):
        row["placeWithout"] = place
    changed = [
        r for r in after if (r["points"], r["place"]) != (r["pointsWithout"], r["placeWithout"])
    ]
    return [
        r | {"points": plain(r["points"]), "pointsWithout": plain(r["pointsWithout"])}
        for r in changed
    ]


def sprint_points(year):
    return [3, 2, 1] if year == 2021 else SPRINT_POINTS


def without_penalty(session, season, driver):
    penalty = next(r["penaltyMs"] for r in session["result"] if r["driver"] == driver)
    year, is_race = session["year"], session["kind"] == "race"
    points_at = dict(enumerate(RACE_POINTS if is_race else sprint_points(year), 1))
    fastest = None
    if is_race and year in FASTEST_LAP_YEARS:
        timed = [lap for lap in session["laps"].values() if lap["timeMs"] and not lap["deleted"]]
        fastest = min(timed, key=lambda lap: lap["timeMs"])["driver"]

    def scored(name, place):
        return points_at.get(place, 0) + (name == fastest and place <= 10)

    if not penalty:
        return {"found": False, "reason": "no-official-time" if penalty is None else "no-penalty"}
    for r in session["result"]:
        if r["points"] != (scored(r["driver"], r["position"]) if r["classified"] else 0):
            return {"found": False, "reason": "unusual-points"}

    def order(r):
        no_time = r["timeMs"] is None
        time = 0 if no_time else r["timeMs"] - (penalty if r["driver"] == driver else 0)
        return (-r["lapsCompleted"], no_time, time, r["position"])

    rows, extra = [], {}
    for place, r in enumerate(
        sorted((r for r in session["result"] if r["classified"]), key=order), 1
    ):
        points = scored(r["driver"], place)
        extra[r["driver"]] = points - r["points"]
        if place != r["position"]:
            rows.append(
                {
                    "driver": r["driver"],
                    "place": r["position"],
                    "placeWithout": place,
                    "points": plain(r["points"]),
                    "pointsWithout": points,
                }
            )
    team_extra = {}
    for entry in session["entries"]:
        team_extra[entry["team"]] = team_extra.get(entry["team"], 0) + extra.get(entry["driver"], 0)
    weekend = next(w for w in season["weekends"] if w["id"] == session["weekend"])
    championship = {
        "drivers": standings_change(weekend["drivers"], "driver", extra),
        "teams": standings_change(weekend["teams"], "team", team_extra),
    }
    return {"found": True, "rows": rows, "championship": championship}


def passes(session, number):
    """Pairs that swapped order between the end of the lap before and the end of this one."""
    laps = session["laps"]
    running = []
    for driver in sorted(d for d, n in laps if n == number):
        before, now = laps.get((driver, number - 1)), laps[driver, number]
        if not before or None in (before["position"], now["position"]):
            continue
        in_pits = before["pitInMs"] is not None or has_pit_time(now)
        if not (in_pits or NEUTRAL & set(now["track"])):
            running.append((driver, before["position"], now["position"]))
    for (a, a_before, a_now), (b, b_before, b_now) in combinations(running, 2):
        if (a_before < b_before) != (a_now < b_now):
            yield (a, b) if a_now < b_now else (b, a)


def find_moments(session, laps, drivers):
    order = ["pass", "pass-at-restart", "stop", "retired", "flag", "notice"]
    found = []  # each with everyone it involves, or None when it concerns the whole field

    def add(moment, lap, driver=None, other=None, text="", involves=None):
        found.append(
            (
                {"moment": moment, "lap": lap, "driver": driver, "other": other, "text": text},
                involves,
            )
        )

    for number in range(2, session["lapsPlanned"] + 1):
        for driver, other in sorted(passes(session, number)):
            restart = any(in_red_flag_period(session, d, number) for d in (driver, other))
            moment = "pass-at-restart" if restart else "pass"
            add(moment, number, driver, other, involves=[driver, other])
    for r in sorted(session["result"], key=lambda r: r["driver"]):
        for number in stops(session, r["driver"]):
            add("stop", number, r["driver"], involves=[r["driver"]])
        if r["outcome"] == "retired":
            last = max((lap["lap"] for lap in laps_of(session, r["driver"])), default=1)
            add("retired", last, r["driver"], involves=[r["driver"]])
    for interval in session["intervals"]:
        if interval["state"] in NEUTRAL:
            done = max(
                (
                    n
                    for (_, n), lap in session["laps"].items()
                    if lap["endMs"] is not None and lap["endMs"] <= interval["startMs"]
                ),
                default=0,
            )
            add("flag", done + 1, text=interval["state"])
    for notice in session["notices"]:
        if (
            notice["lap"]
            and notice["drivers"]
            and notice["flag"] != "blue"
            and "DELETED" not in notice["text"]
        ):
            add(
                "notice",
                notice["lap"],
                notice["drivers"][0],
                text=notice["text"],
                involves=notice["drivers"],
            )
    rows = [
        row
        for row, involves in found
        if laps[0] <= row["lap"] <= laps[1]
        and (drivers is None or involves is None or set(drivers) & set(involves))
    ]
    # A stable sort: within one lap and kind, rows stay in the order they were added above.
    return {"rows": sorted(rows, key=lambda row: (row["lap"], order.index(row["moment"])))}


def lowest_speed(replay, row, track_m):
    """The lowest speed within 60 m of a corner, or None without the car on the whole stretch."""
    middle = (row["lap"] - 1) * replay["track"]["lengthM"] + track_m
    start, end = middle - 60, middle + 60
    if None in (row["startMs"], row["endMs"]):
        return None
    cars = (car["runs"] for car in replay["cars"] if car["driver"] == row["driver"])
    for run in next(cars, []):
        samples = [
            (at, speed)
            for frame, (at, speed) in enumerate(
                zip(accumulate(run["progressM"]), accumulate(run["speedKph"]), strict=True),
                run["startFrame"],
            )
            if row["startMs"] - 5000
            <= replay["startMs"] + frame * 1000 / replay["framesPerSecond"]
            <= row["endMs"] + 5000
        ]
        places = [at for at, _ in samples]
        if places and min(places) <= start and max(places) >= end:
            return min(speed for at, speed in samples if start <= at <= end)
    return None


def compare_laps(session, replay, first, second):
    laps = [session["laps"].get((lap["driver"], lap["lap"])) for lap in (first, second)]
    if any(lap is None or lap["timeMs"] is None for lap in laps):
        return {"found": False, "reason": "no-time"}

    def quicker(one, two):
        return {"faster": leader(two - one, "first", "second"), "byMs": abs(two - one)}

    sectors = [
        None if None in pair else quicker(*pair)
        for pair in zip(*(lap["sectorsMs"] for lap in laps), strict=True)
    ]
    corners, without_positions = [], []
    for corner in replay["track"]["corners"]:
        one, two = (lowest_speed(replay, lap, corner["trackM"]) for lap in laps)
        if one is None or two is None:
            without_positions.append(corner["label"])
        elif abs(one - two) >= 5:
            corners.append(
                {
                    "corner": corner["label"],
                    "faster": "first" if one > two else "second",
                    "byKph": abs(one - two),
                }
            )
    return {
        "found": True,
        **quicker(laps[0]["timeMs"], laps[1]["timeMs"]),
        "sectors": sectors,
        "corners": corners,
        "cornersWithoutPositions": without_positions,
    }


def long_runs(session, drivers):
    stints = {}
    for (driver, _), lap in sorted(session["laps"].items()):
        fair = lap["timeMs"] is not None and not has_pit_time(lap) and lap["track"] == ["green"]
        if fair and (drivers is None or driver in drivers):
            stints.setdefault((driver, lap["stint"]), []).append(lap)
    rows = []
    for (driver, _), laps in stints.items():
        fastest = min(lap["timeMs"] for lap in laps)
        # 103.5%, without floats
        counted = [lap for lap in laps if lap["timeMs"] * 1000 <= fastest * 1035]
        # Laps in a row have the same distance between their number and their place in the list.
        in_a_row = groupby(enumerate(counted), key=lambda pair: pair[1]["lap"] - pair[0])
        for run in ([lap for _, lap in stretch] for _, stretch in in_a_row):
            if len(run) >= LONG_RUN_LAPS:
                rows.append(
                    {
                        "driver": driver,
                        "tyre": run[0]["tyre"],
                        "from": run[0]["lap"],
                        "laps": len(run),
                        "medianMs": median([lap["timeMs"] for lap in run]),
                    }
                )
    return {"rows": sorted(rows, key=lambda row: (row["medianMs"], row["driver"], row["from"]))}


def season_story(season, kind, names):
    key = kind.removesuffix("s")
    weekends = sorted(season["weekends"], key=lambda w: w["round"])
    rounds, changes, settled, last_leader = [], [], None, None
    for i, weekend in enumerate(weekends):
        points = {row[key]: row["points"] for row in weekend[kind]}
        x, y = (points.get(name, 0) for name in names)
        ahead = leader(x - y, *names)
        rounds.append({"round": weekend["round"], "points": [plain(x), plain(y)], "leader": ahead})
        # A tie names no leader, so the lead changes hands only when the other one is next in front.
        if last_leader and ahead and ahead != last_leader:
            changes.append(weekend["round"])
        last_leader = ahead or last_leader
        to_come = [s["id"] for later in weekends[i + 1 :] for s in later["sessions"]]
        cars = 1 if kind == "drivers" else 2
        race = sum(RACE_POINTS[:cars]) + (season["year"] in FASTEST_LAP_YEARS)
        sprint = sum(sprint_points(season["year"])[:cars])
        left = race * to_come.count("race") + sprint * to_come.count("sprint")
        (best, top), (_, second) = sorted(points.items(), key=lambda item: -item[1])[:2]
        if settled is None and top - second > left:
            settled = {"round": weekend["round"], "at": weekend["name"], "name": best}
    return {"rounds": rounds, "changes": changes, "settled": settled}


def standings_after(season, kind, round):
    """Points after a round, and how many of them are new. Nobody listed before had 0."""
    key = kind.removesuffix("s")
    weekends = sorted(season["weekends"], key=lambda w: w["round"])
    now = next(w for w in weekends if w["round"] == round)
    earlier = [w for w in weekends if w["round"] < round]
    before = {row[key]: row["points"] for row in earlier[-1][kind]} if earlier else {}
    return [
        {
            "name": row[key],
            "points": plain(row["points"]),
            "gained": plain(row["points"] - before.get(row[key], 0)),
        }
        for row in now[kind]
    ]


def race_cases(session):
    drivers = [r["driver"] for r in session["result"]]
    top = drivers[:12]
    planned = session["lapsPlanned"]
    full, second_half = [1, planned], [planned // 2 + 1, planned]
    for a, b in [*combinations(top, 2), *((drivers[0], other) for other in drivers[12:])]:
        for rules in ([], ["same-tyre"], ["clear-air"], ["same-tyre", "clear-air"]):
            yield compare_pace, {"a": a, "b": b, "laps": None, "rules": rules}
        yield explain_gap, {"a": a, "b": b, "laps": None}
    for a, b in pairwise(top):
        yield compare_pace, {"a": a, "b": b, "laps": second_half, "rules": []}
        yield explain_gap, {"a": a, "b": b, "laps": second_half}
    for other in drivers[1:]:
        shared = shared_laps(session, drivers[0], other)
        early = [] if shared else [[1, 10]]
        late = [second_half] if shared < second_half[0] else []
        for laps in early + late:
            yield compare_pace, {"a": drivers[0], "b": other, "laps": laps, "rules": []}
            yield explain_gap, {"a": drivers[0], "b": other, "laps": laps}
    for named in (None, *([driver] for driver in top[:6])):
        yield find_moments, {"laps": full, "drivers": named}
    for laps in ([1, 5], [planned - 9, planned]):
        yield find_moments, {"laps": laps, "drivers": None}
    if planned >= 50:
        yield find_moments, {"laps": [40, 50], "drivers": None}
    for other in drivers[1:]:
        yield gap_by_lap, {"a": drivers[0], "b": other}
    around_red_flag = {45, 46, 47, 48} if session["weekend"] == "mexico-city" else set()
    for lap in sorted({1, 10, planned // 2, planned} | around_red_flag):
        yield order_after_lap, {"lap": lap}
    for laps in (full, [planned - 9, planned]):
        for rules in ([], ["clear-air"]):
            yield typical_pace, {"laps": laps, "rules": rules}
    yield led_to_the_end_from, {}
    for driver in drivers:
        yield tyre_sets, {"driver": driver}
        yield laps_behind_winner, {"driver": driver}


def best_lap(session, driver, segment):
    """The lap that set the official time of a segment, or None."""
    best = next(r["segmentsMs"][segment - 1] for r in session["result"] if r["driver"] == driver)
    laps = [
        lap["lap"]
        for lap in laps_of(session, driver)
        if lap["segment"] == segment and lap["timeMs"] == best
    ]
    return {"driver": driver, "lap": laps[0]} if best and laps else None


def qualifying_cases(session):
    drivers = [r["driver"] for r in session["result"]]
    best = {(d, segment): best_lap(session, d, segment) for d in drivers for segment in (1, 2, 3)}
    shared = max(s for s in (1, 2, 3) if all(best[d, s] for d in drivers[:5]))
    pairs = [(best[a, shared], best[b, shared]) for a, b in combinations(drivers[:5], 2)]
    pairs += [(best[d, 1], best[d, 3]) for d in drivers if best[d, 1] and best[d, 3]]
    # The only timed lap with a hole in its positions, at corner 13.
    pairs += [(best[drivers[0], 1], {"driver": "BOR", "lap": 5})]
    return [(compare_laps, {"first": first, "second": second}) for first, second in pairs]


def season_cases(season):
    final = max(season["weekends"], key=lambda w: w["round"])
    for kind, key, count in (("drivers", "driver", 6), ("teams", "team", 5)):
        for names in combinations([row[key] for row in final[kind][:count]], 2):
            yield season_story, {"kind": kind, "names": list(names)}
        for weekend in season["weekends"]:
            yield standings_after, {"kind": kind, "round": weekend["round"]}


def altered_cases(session):
    """Gaps in the data that no real fixture has, each with the fields to replace first."""
    winner = next(r for r in session["result"] if r["position"] == 1)
    before_lead = led_to_the_end_from(session) - 1

    def change(driver, lap, field, value):
        return [{"driver": driver, "lap": lap, "field": field, "value": value}]

    return [
        (order_after_lap, {"lap": 10}, change("HAM", 10, "endMs", None)),
        (order_after_lap, {"lap": 10}, change("HAM", 10, "position", None)),
        (order_after_lap, {"lap": 10}, change("BOR", 10, "endMs", None)),
        (order_after_lap, {"lap": 10}, change("ANT", 10, "position", None)),  # the leader
        (led_to_the_end_from, {}, change(winner["driver"], winner["lapsCompleted"], "position", 2)),
        (led_to_the_end_from, {}, change(winner["driver"], before_lead, "position", None)),
    ]


def session_cases(session):
    drivers = [r["driver"] for r in session["result"]]
    yield get_facts, {"drivers": drivers}
    if session["kind"] in ("race", "sprint"):
        yield from race_cases(session)
    if session["kind"] in ("race", "sprint") and session["year"] >= 2024:
        yield from ((without_penalty, {"driver": driver}) for driver in drivers)
    if session["kind"] == "qualifying":
        yield from qualifying_cases(session)
    if session["kind"] == "practice":
        yield from ((long_runs, {"drivers": drivers}) for drivers in (None, ["VER", "NOR", "PIA"]))


def main():
    seasons = {year: read(year) for year in ("2024", "2026")}
    replay = read(f"{QUALIFYING}.replay")

    def more(call, name):  # what a call reads besides the session
        if call is without_penalty:
            return [seasons[name[:4]]]
        return [replay] if call is compare_laps else []

    files = {name: read_session(name) for name in SESSIONS}
    cases = [
        (name, session, *case) for name, session in files.items() for case in session_cases(session)
    ]
    cases += [
        (year, season, *case) for year, season in seasons.items() for case in season_cases(season)
    ]
    answers = [
        {
            "fixture": name,
            "call": CALLS[call],
            "args": args,
            "answer": call(file, *more(call, name), **args),
        }
        for name, file, call, args in cases
    ]
    answers += [
        {
            "fixture": ALTERED,
            "call": CALLS[call],
            "args": args,
            "changed": changes,
            "answer": call(altered(files[ALTERED], changes), **args),
        }
        for call, args, changes in altered_cases(files[ALTERED])
    ]
    text = json.dumps(answers, sort_keys=True, separators=(",", ":"))
    (HERE / "answers.json.gz").write_bytes(
        gzip.compress(text.encode(), mtime=0)
    )  # same bytes every run
    print(f"{len(answers)} answers")


CALLS = {
    compare_pace: "comparePace",
    explain_gap: "explainGap",
    get_facts: "getFacts",
    without_penalty: "withoutPenalty",
    find_moments: "findMoments",
    compare_laps: "compareLaps",
    long_runs: "longRuns",
    season_story: "seasonStory",
    gap_by_lap: "gapByLap",
    order_after_lap: "orderAfterLap",
    typical_pace: "typicalPace",
    led_to_the_end_from: "ledToTheEndFrom",
    tyre_sets: "tyreSets",
    laps_behind_winner: "lapsBehindWinner",
    standings_after: "standingsAfter",
}

if __name__ == "__main__":
    main()
