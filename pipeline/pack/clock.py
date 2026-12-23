"""Decides when each lap started and ended."""

from dataclasses import dataclass
from statistics import median

from ..sources import OfficialRaceRow, SourceLap

CLOCK_ERROR_MS = 250
"""How far a sound clock may be from an official time. The live feed is up to 218 ms off, for a car
that ended its first lap in the pits in Spa 2019."""
STEADY_ERROR_MS = 1000
"""The same, for a feed that is off by as much on every lap. In Mexico 2019 it has eleven cars up to
0.75 s late from the first lap to the last. The only one with an official race time has it by its
lap times."""
PENALTY_STEP_MS = 5000
MOST_PENALTY_MS = 50_000
"""Less than any lap, so a miscounted lap can never pass for a penalty."""
ROUNDING_MS = 2


@dataclass(frozen=True)
class LapSpan:
    start_ms: int | None
    end_ms: int | None


@dataclass(frozen=True)
class RaceClock:
    lights_out_ms: int
    spans: dict[tuple[str, int], LapSpan]
    """Every completed lap, and the one a retired car was on."""


def feed_spans(laps: tuple[SourceLap, ...]) -> dict[tuple[str, int], LapSpan]:
    """The feed's own clock. After a car stops, only the lap it was on is kept, without an end."""
    spans: dict[tuple[str, int], LapSpan] = {}
    stopped: set[tuple[str, int]] = set()
    for lap in laps:
        if lap.end_invented:
            stopped.add((lap.driver, lap.lap))
            if (lap.driver, lap.lap - 1) in stopped:
                continue
        spans[lap.driver, lap.lap] = LapSpan(lap.start_ms, None if lap.end_invented else lap.end_ms)
    return spans


def race_clock(laps: tuple[SourceLap, ...], official: dict[str, OfficialRaceRow]) -> RaceClock:
    """Two sources can say when a lap ended: the live feed, and the lap times added up.

    The feed is often a few hundredths off and sometimes a minute. Added lap times are exact, but
    only when none is missing or wrong. So the feed is used for a driver with a missing lap time,
    or whose lap times do not lead to the official race time. A car without one, usually retired,
    needs lap times that agree with the feed, unless the feed itself has holes.
    """
    raced = _raced(laps, official)
    lights_out = _lights_out(raced, official)
    spans = {}
    for driver, rows in raced.items():
        added = _added_up(rows, lights_out)
        feed = _from_feed(rows, official[driver], lights_out)
        spans |= added if _is_right(added, feed, official[driver], lights_out) else feed
    return RaceClock(lights_out, spans)


def _raced(
    laps: tuple[SourceLap, ...], official: dict[str, OfficialRaceRow]
) -> dict[str, list[SourceLap]]:
    """Completed laps, and the unfinished one of a car that did not finish. The source
    adds empty laps after a retirement, and one after the finish when a race is cut short."""
    raced: dict[str, list[SourceLap]] = {}
    for lap in laps:
        row = official[lap.driver]
        if lap.lap <= row.laps + (row.outcome not in {"finished", "disqualified"}):
            raced.setdefault(lap.driver, []).append(lap)
    return raced


def _lights_out(raced: dict[str, list[SourceLap]], official: dict[str, OfficialRaceRow]) -> int:
    first = [rows[0] for rows in raced.values()]
    starts = [
        lap.end_ms - lap.time_ms
        for lap in first
        if lap.end_ms is not None and lap.time_ms is not None
    ]
    if starts:
        return round(median(starts))
    # Without lap 1 times, count back from the finish. Penalties move a few cars, not the middle.
    return round(
        median(
            lap.end_ms - row.time_ms
            for driver, row in official.items()
            for lap in raced.get(driver, [])
            if lap.lap == row.laps and lap.end_ms is not None and row.time_ms is not None
        )
    )


def _added_up(laps: list[SourceLap], lights_out: int) -> dict[tuple[str, int], LapSpan]:
    spans = {}
    at: int | None = lights_out
    for lap in laps:
        end = None if at is None or lap.time_ms is None else at + lap.time_ms
        spans[lap.driver, lap.lap] = LapSpan(at, end)
        at = end
    return spans


def _is_right(
    added: dict[tuple[str, int], LapSpan],
    feed: dict[tuple[str, int], LapSpan],
    row: OfficialRaceRow,
    lights_out: int,
) -> bool:
    completed = [(row_driver, lap) for row_driver, lap in added if lap <= row.laps]
    if any(added[lap].end_ms is None for lap in completed):
        return False
    if any(feed[lap].end_ms is None for lap in completed):
        return True
    if row.time_ms is None or not completed:
        late = [added[lap].end_ms - feed[lap].end_ms for lap in completed]
        is_steady = max(late, default=0) - min(late, default=0) <= ROUNDING_MS
        most = STEADY_ERROR_MS if is_steady else CLOCK_ERROR_MS
        return all(abs(ms) <= most for ms in late)
    added_later = row.time_ms - (added[completed[-1]].end_ms - lights_out)
    return abs(added_later - nearest_penalty(added_later)) <= ROUNDING_MS


def _from_feed(
    laps: list[SourceLap], row: OfficialRaceRow, lights_out: int
) -> dict[tuple[str, int], LapSpan]:
    """A lap starts where the last one ended. The feed starts it at the restart after a red flag,
    while the lap time includes the stoppage."""
    spans = {}
    at: int | None = lights_out
    for lap in laps:
        end = lap.end_ms if lap.lap <= row.laps else None
        spans[lap.driver, lap.lap] = LapSpan(at, end)
        at = end
    return spans


def nearest_penalty(added_ms: int) -> int:
    """Time penalties come in steps of five seconds."""
    steps = round(added_ms / PENALTY_STEP_MS) * PENALTY_STEP_MS
    return min(max(0, steps), MOST_PENALTY_MS)
