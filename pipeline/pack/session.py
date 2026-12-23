"""Builds the session file from what the sources say."""

import re
from dataclasses import replace

from ..sources import (
    OfficialPracticeRow,
    OfficialQualifyingRow,
    OfficialRaceRow,
    SessionId,
    SourceLap,
    SourceNotice,
    SourceSession,
)
from .clock import LapSpan, RaceClock, feed_spans, nearest_penalty, race_clock
from .track_state import intervals, states_during
from .version import FORMAT_VERSION

SECTOR_ERROR_MS = 3
LAPS_TAKEN = {
    (2019, "canadian", "qualifying"): {("GRO", 14)},
    (2022, "austrian", "qualifying"): {("PER", 17), ("PER", 20), ("PER", 23)},
    (2025, "emilia-romagna", "qualifying"): {("BEA", 8)},
}
"""Officially without a time, with every lap named. Grosjean's in Montreal and Bearman's in Imola
ended as the red flag came out. Perez was over the track limits in Spielberg and lost what he drove
after it.
Without a name here, a lap faster than the official best is an error of the timing source."""
FEED_IS_OFF = {
    (2019, "chinese"): frozenset({"ALB", "KUB"}),
    (2019, "belgian"): frozenset({"RAI", "SAI"}),
    (2019, "russian"): frozenset({"RIC"}),
    (2019, "mexican"): frozenset({"GIO", "GRO", "HUL", "KUB", "MAG", "RAI", "RUS", "STR"}),
}
"""Cars without an official race time that the live feed has 0.2 to 0.75 s early or late from the
first lap on. Every lap time of theirs is the one of the official lap history. They are named
because a wrong time for the first lap looks the same."""
DRIVER_IN_TEXT = re.compile(r"\(([A-Z]{3})\)")

Official = (
    tuple[OfficialRaceRow, ...]
    | tuple[OfficialQualifyingRow, ...]
    | tuple[OfficialPracticeRow, ...]
)


def pack_session(
    source: SourceSession,
    official: Official,
    team_ids: dict[str, str],
    *,
    year: int,
    weekend: str,
    session: SessionId,
    with_positions: set[str],
) -> dict:
    """`team_ids` maps the team names of this season to their ids. `with_positions` holds the
    drivers who are in the replay."""
    driver_of = {entry.number: entry.driver for entry in source.entries}
    kind = "practice" if session.startswith("practice") else session
    timeline = intervals(source)

    extra: dict = {}
    taken: set[tuple[str, int]] = set()
    if kind in {"race", "sprint"}:
        rows = {
            driver_of[row.number]: _with_laps(row, driver_of[row.number], source)
            for row in official
        }
        clock = race_clock(source.laps, rows, FEED_IS_OFF.get((year, weekend), frozenset()))
        spans = clock.spans
        result = _race_result(rows, clock)
        extra = {
            "lapsPlanned": source.laps_planned,
            "lightsOutMs": clock.lights_out_ms,
        }
    else:
        spans = feed_spans(source.laps)
        result = [_timed_result(driver_of[row.number], row) for row in official]
        if kind != "practice":
            by_driver = {driver_of[row.number]: row for row in official}
            taken = _times_taken_away(source, by_driver)
            taken |= LAPS_TAKEN.get((year, weekend, session), set())

    no_times = any(notice.at_ms is None for notice in source.notices)
    return {
        "formatVersion": FORMAT_VERSION,
        "kind": kind,
        "year": year,
        "weekend": weekend,
        "session": session,
        "entries": [
            {
                "driver": entry.driver,
                "number": entry.number,
                "firstName": entry.first_name,
                "lastName": entry.last_name,
                "team": team_ids[entry.team_name],
                "hasPositions": entry.driver in with_positions,
            }
            for entry in source.entries
        ],
        "laps": [
            _lap(lap, spans[lap.driver, lap.lap], timeline, (lap.driver, lap.lap) in taken)
            for lap in source.laps
            if (lap.driver, lap.lap) in spans
        ],
        "intervals": timeline,
        "notices": [_notice(notice, driver_of) for notice in source.notices],
        "lacks": ["notice-times"] if no_times else [],
        "result": sorted(result, key=lambda row: row["position"]),
        **extra,
    }


def _lap(lap: SourceLap, span: LapSpan, timeline: list[dict], is_taken: bool) -> dict:
    return {
        "driver": lap.driver,
        "lap": lap.lap,
        "startMs": span.start_ms,
        "endMs": span.end_ms,
        "timeMs": lap.time_ms,
        "sectorsMs": list(lap.sectors_ms) if _adds_up(lap) else [None, None, None],
        "tyre": lap.tyre,
        "tyreAgeLaps": lap.tyre_age,
        "stint": lap.stint,
        "position": lap.position,
        "pitInMs": lap.pit_in_ms,
        "pitOutMs": lap.pit_out_ms,
        "track": states_during(timeline, span.start_ms, span.end_ms),
        "deleted": True if is_taken else lap.deleted,
        "segment": lap.segment,
    }


def _adds_up(lap: SourceLap) -> bool:
    """When the sectors are not the lap, one of the three is wrong and nobody knows which."""
    if lap.time_ms is None or None in lap.sectors_ms:
        return True
    return abs(sum(lap.sectors_ms) - lap.time_ms) <= SECTOR_ERROR_MS


def _notice(notice: SourceNotice, driver_of: dict[int, str]) -> dict:
    named = [code for code in DRIVER_IN_TEXT.findall(notice.text) if code in driver_of.values()]
    if notice.number is not None:
        named.append(driver_of[notice.number])
    return {
        "timeMs": notice.at_ms,
        "lap": notice.lap,
        "text": notice.text,
        "flag": notice.flag,
        "drivers": list(dict.fromkeys(named)),
    }


def _times_taken_away(
    source: SourceSession, official: dict[str, OfficialQualifyingRow]
) -> set[tuple[str, int]]:
    """Qualifying laps that lost their time after the timing screens had shown it. Two sources have
    to agree on what is left, because a hole in one of them looks the same.

    The driver was disqualified and has no times. Or they took part in a part they had not reached,
    as Hulkenberg in Bahrain 2025.
    """
    # Ten cars reach the third part, and half of the others go out in each of the first two. Teams
    # are counted, because a car that sets no time or stays in the garage is missing elsewhere.
    cars = 2 * len({entry.team_name for entry in source.entries})
    admitted = {1: cars, 2: 10 + (cars - 10) // 2, 3: 10}
    taken = set()
    for driver, row in official.items():
        if not row.confirmed:
            continue
        for lap in source.laps:
            if lap.driver != driver or lap.segment is None or not _is_flying(lap):
                continue
            has_no_place = not any(row.segments_ms) or row.position > admitted[lap.segment]
            if row.segments_ms[lap.segment - 1] is None and has_no_place:
                taken.add((driver, lap.lap))
    return taken


def _is_flying(lap: SourceLap) -> bool:
    """A lap that began or ended in the pits never counted, so nobody took its time away."""
    ended_in_pits = None not in (lap.pit_in_ms, lap.end_ms) and lap.pit_in_ms < lap.end_ms
    return lap.time_ms is not None and lap.pit_out_ms is None and not ended_in_pits


def _timed_result(driver: str, row: OfficialQualifyingRow | OfficialPracticeRow) -> dict:
    best = (
        {"segmentsMs": list(row.segments_ms)}
        if isinstance(row, OfficialQualifyingRow)
        else {"bestMs": row.best_ms}
    )
    return {"driver": driver, "position": row.position, **best}


def _with_laps(row: OfficialRaceRow, driver: str, source: SourceSession) -> OfficialRaceRow:
    """Where the record has no number of laps, the ones the timing source saw completed."""
    if row.laps is not None:
        return row
    done = [
        lap.lap
        for lap in source.laps
        if lap.driver == driver and lap.end_ms is not None and not lap.end_invented
    ]
    return replace(row, laps=max(done, default=0))


def _race_result(official: dict[str, OfficialRaceRow], clock: RaceClock) -> list[dict]:
    winner = next(row for row in official.values() if row.position == 1)
    penalties = {
        driver: _penalty(row, clock.spans.get((driver, row.laps)), clock.lights_out_ms)
        for driver, row in official.items()
    }
    # When each car on the winner's lap crossed the line, before penalties.
    crossed = {
        driver: row.time_ms - penalties[driver]
        for driver, row in official.items()
        if row.laps == winner.laps and row.time_ms is not None and penalties[driver] is not None
    }
    first_across = min(crossed.values())
    return [
        {
            "driver": driver,
            "position": row.position,
            "outcome": row.outcome,
            "classified": row.classified,
            "lapsCompleted": row.laps,
            "grid": row.grid,
            "points": row.points,
            "timeMs": row.time_ms,
            "gapMs": row.time_ms - winner.time_ms
            if row.laps == winner.laps and row.time_ms is not None
            else None,
            "roadGapMs": crossed[driver] - first_across if driver in crossed else None,
            "penaltyMs": penalties[driver],
        }
        for driver, row in official.items()
    ]


def _penalty(row: OfficialRaceRow, last_lap: LapSpan | None, lights_out: int) -> int | None:
    if row.time_ms is None or last_lap is None or last_lap.end_ms is None:
        return None
    return nearest_penalty(row.time_ms - (last_lap.end_ms - lights_out))
