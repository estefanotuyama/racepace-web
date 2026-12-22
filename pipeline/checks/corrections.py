"""Says what the pipeline changed in the sources, and refuses a session where it is too much."""

from ..sources import SourceSession
from .report import Check

SECTORS_LOST = 0.15
"""Of the laps with every sector. The first practice in Las Vegas 2025 loses 14%, and the other
sessions of 2025 and 2026 none."""


def check_corrections(source: SourceSession, official: tuple, session: dict) -> list[Check]:
    source_of = {(lap.driver, lap.lap): lap for lap in source.laps}
    pairs = [(lap, source_of[lap["driver"], lap["lap"]]) for lap in session["laps"]]
    full = [(lap, raw) for lap, raw in pairs if raw.time_ms and None not in raw.sectors_ms]
    lost = sum(None in lap["sectorsMs"] for lap, _ in full)
    is_too_much = lost > SECTORS_LOST * len(full)
    wrong = f"{lost} of {len(full)} laps have sectors that do not add up"
    checks = [Check("few sectors are wrong", (wrong,) if is_too_much else (), wrong)]

    driver_of = {entry["number"]: entry["driver"] for entry in session["entries"]}
    changed = [
        f"{lap['driver']} lap {lap['lap']} lost its time"
        for lap, raw in pairs
        if lap["deleted"] and not raw.deleted
    ] + [
        f"{driver_of[row.number]} moved to place {row.position}"
        for row in official
        if getattr(row, "moved", False)
    ]
    if changed:
        checks.append(Check("two sources agree on what was corrected", (), ", ".join(changed)))
    return checks
