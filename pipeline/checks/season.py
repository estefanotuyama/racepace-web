"""Checks the season file: points scored in each race and sprint must lead to its standings."""

from collections import defaultdict

from ..pack import RaceWeekend
from .report import Check


def check_season(file: dict, weekends: list[RaceWeekend], rounds: int) -> list[Check]:
    """`rounds` is how many the official calendar has."""
    numbers = [weekend["round"] for weekend in file["weekends"]]
    in_order = Check(
        "every round is there once",
        () if numbers == list(range(1, rounds + 1)) else (f"rounds are {numbers}",),
        f"{len(numbers)} rounds",
    )
    return [in_order, _points(file, weekends)]


POINTS_TAKEN = {(2018, "force_india"): (13, 59), (2020, "racing_point"): (1, 15)}
"""With the first round without them, never below 0. Force India was sold and began again from 0 in
Spa. Racing Point had copied brake ducts, and the record counts that from the first round."""


def _points(file: dict, weekends: list[RaceWeekend]) -> Check:
    code_of = {entry.number: entry.driver for weekend in weekends for entry in weekend.entries}
    scored: dict[str, float] = defaultdict(float)
    problems, compared = [], 0
    for weekend, written in zip(weekends, file["weekends"], strict=True):
        for row in (*weekend.official.race, *weekend.official.sprint):
            scored[row.team] += row.points
            scored[code_of[row.number]] += row.points
        standings = {row["driver"]: row["points"] for row in written["drivers"]}
        standings |= {row["team"]: row["points"] for row in written["teams"]}
        for name in scored.keys() - standings.keys():
            if scored[name] > 0:
                problems.append(f"round {written['round']}: {name} is not in the standings")
        for name, points in standings.items():
            compared += 1
            first, taken = POINTS_TAKEN.get((file["year"], name), (1, 0))
            left = max(0, scored[name] - (taken if written["round"] >= first else 0))
            if left != points:
                problems.append(
                    f"round {written['round']}: {name} scored {left}, file says {points}"
                )
    return Check("points add up to the standings", tuple(problems), f"{compared} totals")
