"""Says what the pipeline changed in the sources, and refuses a session where it is too much."""

from collections import Counter

from ..pack import FEED_IS_OFF
from ..sources import SourceSession
from .report import Check

SECTORS_LOST = 0.15
"""Of the laps with every sector. The first practice in Las Vegas 2025 loses 14%, and the other
sessions of 2024 to 2026 less than 2%."""

SECTORS_LOST_BY_ONE = 0.5
"""Of the laps of one driver. Above it their rows are a lap off. Russell loses 7 of 21 there."""


def check_corrections(source: SourceSession, official: tuple, session: dict) -> list[Check]:
    source_of = {(lap.driver, lap.lap): lap for lap in source.laps}
    pairs = [(lap, source_of[lap["driver"], lap["lap"]]) for lap in session["laps"]]
    full = [(lap, raw) for lap, raw in pairs if raw.time_ms and None not in raw.sectors_ms]
    driven = Counter(lap["driver"] for lap, _ in full)
    lost = Counter(lap["driver"] for lap, _ in full if None in lap["sectorsMs"])
    note = f"{lost.total()} of {len(full)} laps have sectors that do not add up"
    problems = [
        f"{driver} has {laps} of {driven[driver]} laps with wrong sectors"
        for driver, laps in lost.items()
        if laps > SECTORS_LOST_BY_ONE * driven[driver]
    ]
    if lost.total() > SECTORS_LOST * len(full):
        problems.append(note)
    checks = [Check("few sectors are wrong", tuple(problems), note)]

    driver_of = {entry["number"]: entry["driver"] for entry in session["entries"]}
    changed = [
        f"{lap['driver']} lap {lap['lap']} lost its time"
        for lap, raw in pairs
        if lap["deleted"] and not raw.deleted
    ] + [
        f"{driver_of[row.number]} has a place or times that are not from the record"
        for row in official
        if getattr(row, "settled", False)
    ]
    if changed:
        checks.append(Check("corrected in the official result", (), ", ".join(changed)))
    off = FEED_IS_OFF.get((session["year"], session["weekend"]))
    if off and session["session"] == "race":
        note = f"{', '.join(sorted(off))}, whose lap times are those of the official history"
        checks.append(Check("clock taken from the lap times", (), note))
    return checks
