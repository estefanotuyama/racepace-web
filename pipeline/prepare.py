"""Prepares sessions of one season: fetch, pack, check, and publish only if every check passes."""

from collections import Counter
from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass, replace
from itertools import combinations
from pathlib import Path

from .checks import (
    Check,
    check_corrections,
    check_format,
    check_movement,
    check_replay,
    check_season,
    check_session,
    check_teams,
)
from .pack import RaceWeekend, pack_replay, pack_season, pack_session, team_ids
from .publish import file_name, published_files, write
from .sources import (
    DOWNLOADS_AT_ONCE,
    Downloads,
    OfficialQualifyingRow,
    OfficialRaceRow,
    OfficialRound,
    OfficialSource,
    OpenF1Source,
    SessionId,
    SourceEntry,
    TimingSource,
)

DISQUALIFIED = {
    *((2019, 4, 7), (2019, 4, 10), (2019, 15, 3)),
    *((2023, 10, 77), (2024, 8, 20), (2024, 8, 27), (2024, 15, 23), (2024, 17, 10)),
}
"""Year, round and car. Disqualified from qualifying: Raikkonen and Gasly in Baku 2019, Ricciardo in
Singapore, Bottas in Silverstone, Magnussen and Hulkenberg in Monaco, Albon in Zandvoort and Gasly
in Baku again. Of the first three the record only says that they have no time. The others still have
their old place and times, next to the car that moved up. They are named because a hole in a source
looks the same."""


@dataclass(frozen=True)
class Report:
    checks: dict[str, list[Check]]
    """By what was checked: 'season', or 'weekend/session'."""
    sizes: dict[str, int]
    """Compressed size of every file written. Empty when a check failed."""

    @property
    def passed(self) -> bool:
        return all(check.passed for checks in self.checks.values() for check in checks)


@dataclass(frozen=True)
class Season:
    year: int
    timing: TimingSource
    official: OfficialSource
    openf1: OpenF1Source
    weekends: list[RaceWeekend]
    rounds: int
    """How many the official calendar has."""


def prepare(downloads: Downloads, folder: Path, year: int, wanted: list[str]) -> Report:
    """`wanted` lists sessions as 'weekend/session', such as 'abu-dhabi/race'."""
    season = _open_season(downloads, year)
    checks: dict[str, list[Check]] = {}
    ready: dict[str, dict] = {}
    files = published_files(folder, year)
    for place in wanted:
        session, replay, checks[place] = _prepare_session(season, place)
        names = {"session": file_name(f"{year}/{place}", "session", session), "replay": None}
        ready[names["session"]] = session
        if replay is not None:
            names["replay"] = file_name(f"{year}/{place}", "replay", replay)
            ready[names["replay"]] = replay
        files[place] = names

    calendar = pack_season(year, season.weekends, files)
    checks["season"] = [
        check_format("season", calendar),
        *check_season(calendar, season.weekends, season.rounds),
    ]
    report = Report(checks, {})
    if not report.passed:
        return report
    # The season file is last, so nobody is sent to a file that is not there yet.
    ready[f"{year}.json"] = calendar
    return Report(checks, {name: write(folder, name, content) for name, content in ready.items()})


def _open_season(downloads: Downloads, year: int) -> Season:
    timing, official = TimingSource(downloads, year), OfficialSource(downloads, year)
    rounds = official.rounds()
    by_name = {weekend.name: weekend for weekend in rounds}
    by_date = {weekend.date: weekend for weekend in rounds}

    def weekend(event: str) -> RaceWeekend:
        # The two sources name a few races differently, such as Brazil and São Paulo.
        official = by_name.get(event) or by_date[timing.header(event, "race").day]
        return RaceWeekend(official, event, timing.entries(event, "race"))

    with ThreadPoolExecutor(DOWNLOADS_AT_ONCE) as pool:
        weekends = sorted(pool.map(weekend, timing.events()), key=lambda w: w.official.round)
    return Season(year, timing, official, OpenF1Source(downloads, year), weekends, len(rounds))


def _prepare_session(season: Season, place: str) -> tuple[dict, dict | None, list[Check]]:
    weekend_id, _, session = place.partition("/")
    weekend = next(w for w in season.weekends if w.id == weekend_id)
    if session not in weekend.official.starts:
        raise ValueError(f"{season.year} {weekend_id} has no {session}")

    key = season.timing.header(weekend.event, session).key
    official = _official(season, weekend.official, session, key)
    entries = season.timing.entries(weekend.event, session) or season.openf1.entries(key)
    entries += _missing(season, weekend, entries, official, key)
    source = season.timing.session(weekend.event, session, entries)
    traces = season.timing.traces(weekend.event, session, source.laps)

    where = {"year": season.year, "weekend": weekend.id, "session": session}

    def pack(replay: dict | None) -> dict:
        seen = {car["driver"] for car in replay["cars"]} if replay else set()
        ids = team_ids(season.weekends)
        return pack_session(source, official, ids, with_positions=seen, **where)

    replay = pack_replay(source, traces, **where) if traces else None
    without = "too few laps with sound car positions" if traces else None
    packed = pack(replay)
    movement = None if replay is None else check_movement(replay)
    if movement is not None and not movement.passed:
        replay, without = None, movement.problems[0]
        packed = pack(None)
    checks = [check_format("session", packed), *check_session(packed)]
    checks += check_corrections(source, official, packed)
    if session in {"race", "sprint"}:
        checks.append(check_teams(packed, {row.number: row.team for row in official}))
    if replay is not None:
        checks += [check_format("replay", replay), movement, *check_replay(replay, packed)]
    elif without:
        checks.append(Check("goes without a replay", (), without))
    return packed, replay, checks


def _missing(
    season: Season,
    weekend: RaceWeekend,
    entries: tuple[SourceEntry, ...],
    official: tuple,
    key: int,
) -> tuple[SourceEntry, ...]:
    """Cars in the official result that the timing source leaves out, as when one never started."""
    present = {entry.number for entry in entries}
    left_out = [row for row in official if row.number not in present]
    if not left_out:
        return ()
    known = {entry.number: entry for other in season.weekends for entry in other.entries}
    if not isinstance(left_out[0], OfficialRaceRow):
        # Without the second source, the team is the one of the race on the same weekend. Russell
        # drove for another one in Sakhir 2020.
        there = {entry.number: entry for entry in weekend.entries}
        there |= {entry.number: entry for entry in season.openf1.entries(key)}
        return tuple(there[row.number] for row in left_out)
    # The official race result has the team but not every name, so names come from other weekends.
    name_of = {team: name for name, team in team_ids(season.weekends).items()}
    return tuple(replace(known[row.number], team_name=name_of[row.team]) for row in left_out)


def _official(season: Season, weekend: OfficialRound, session: SessionId, key: int) -> tuple:
    if session in {"race", "sprint"}:
        rows = weekend.race if session == "race" else weekend.sprint
        return _settled(rows, season.openf1.race(key)) if _out_of_order(rows) else rows
    if session == "qualifying":
        rows = season.official.qualifying(weekend.round)
        others = season.openf1.qualifying(key)
        return _confirmed(rows, others, (season.year, weekend.round)) if rows else others
    if session == "sprint-qualifying":
        return season.openf1.qualifying(key)
    return season.openf1.practice(key)


def _out_of_order(rows: tuple[OfficialRaceRow, ...]) -> set[int]:
    """Cars that are behind one that took longer for the same laps. One of the two is wrong."""
    timed = [row for row in rows if row.time_ms is not None]
    return {
        behind.number
        for ahead, behind in combinations(timed, 2)
        if behind.laps == ahead.laps and behind.time_ms < ahead.time_ms
    }


def _settled(
    rows: tuple[OfficialRaceRow, ...], others: dict[int, tuple[int, int]]
) -> tuple[OfficialRaceRow, ...]:
    """With the places of the second source, and its times for the cars out of order. The record is
    kept, and then refused, where the second source says more than that: another time for any other
    car, or another place for one with points."""
    wrong = _out_of_order(rows)
    now = []
    for row in rows:
        position, time_ms = others.get(row.number, (row.position, row.time_ms))
        is_other_time = row.time_ms is not None and time_ms != row.time_ms
        if is_other_time and row.number not in wrong or row.points and position != row.position:
            return rows
        new = replace(row, position=position, time_ms=time_ms if is_other_time else row.time_ms)
        now.append(replace(new, settled=new != row))
    return tuple(sorted(now, key=lambda row: row.position))


def _confirmed(
    rows: tuple[OfficialQualifyingRow, ...],
    others: tuple[OfficialQualifyingRow, ...],
    at: tuple[int, int],
) -> tuple[OfficialQualifyingRow, ...]:
    """The official record next to a second source. Where the record contradicts itself, the second
    source decides: two cars in one place, or one time in two parts of qualifying."""
    other_of = {row.number: row for row in others}
    shared = {place for place, cars in Counter(row.position for row in rows).items() if cars > 1}

    def compared(row: OfficialQualifyingRow) -> OfficialQualifyingRow:
        other = other_of.get(row.number)
        if other is None:
            return replace(row, confirmed=bool(others) and not any(row.segments_ms))
        pairs = list(zip(row.segments_ms, other.segments_ms, strict=True))
        times = [time for time, _ in pairs if time is not None]
        is_repeated = len(set(times)) < len(times)
        is_complete = all(theirs is not None for ours, theirs in pairs if ours is not None)
        settled = replace(
            row,
            position=other.position if row.position in shared else row.position,
            segments_ms=other.segments_ms if is_repeated and is_complete else row.segments_ms,
        )
        return replace(
            settled,
            confirmed=other.segments_ms == settled.segments_ms,
            settled=settled != row,
        )

    out = {car for year, round, car in DISQUALIFIED if (year, round) == at}
    placed = [compared(row) for row in rows if row.number not in out]
    free = sorted(set(range(1, len(rows) + 1)) - {row.position for row in placed})
    if out and free[0] < max(row.position for row in placed if any(row.segments_ms)):
        raise ValueError(f"The record of {at} has a disqualified car in a place of its own")
    last = [
        replace(
            row,
            position=place,
            segments_ms=(None, None, None),
            confirmed=True,
            settled=any(row.segments_ms) or row.position != place,
        )
        for row, place in zip((row for row in rows if row.number in out), free, strict=False)
    ]
    return tuple(sorted(placed + last, key=lambda row: row.position))
