"""TracingInsights: laps, race control and car positions, one repository per year.

https://github.com/TracingInsights
"""

import re
from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass, replace
from datetime import UTC, datetime, timedelta, timezone
from itertools import groupby, pairwise

import numpy as np
from pydantic import BaseModel, Field, TypeAdapter

from .download import DOWNLOADS_AT_ONCE, Downloads
from .fields import Seconds, Source
from .model import (
    Corner,
    SessionId,
    SourceEntry,
    SourceLap,
    SourceNotice,
    SourceSession,
    TrackState,
)

FOLDERS: dict[SessionId, str] = {
    "practice-1": "Practice 1",
    "practice-2": "Practice 2",
    "practice-3": "Practice 3",
    "sprint-qualifying": "Sprint Qualifying",
    "sprint": "Sprint",
    "qualifying": "Qualifying",
    "race": "Race",
}
OTHER_FOLDERS: dict[tuple[int, SessionId], str] = {
    (2021, "sprint"): "Sprint Qualifying",
    (2023, "sprint-qualifying"): "Sprint Shootout",
}
"""What the sessions were called at first."""
TRACK_STATES: dict[str, TrackState] = {
    "1": "green",
    "2": "yellow",
    "4": "safety-car",
    "5": "red",
    "6": "virtual-safety-car",
    "7": "virtual-safety-car",
}
ROUNDING_MS = 3
FEED_ERROR_MS = 200
"""How far the feed's clock may be from an official time."""
LATE_END_MS = 1000
"""Up to 546 ms, for a lap in the garage of the qualifying in Monza 2019."""
HOUR_MS = 3_600_000
NO_TYRE = {"UNKNOWN", "TEST_UNKNOWN"}


class _Driver(Source):
    driver: str
    dn: int | None = None
    fn: str | None = None
    ln: str | None = None
    team: str | None = None
    tc: str | None = None


class _Drivers(Source):
    drivers: list[_Driver]


class _Laps(Source):
    drv: list[str]
    lap: list[int]
    time: list[Seconds | None]
    lST: list[Seconds | None]
    sesT: list[Seconds | None]
    s1: list[Seconds | None]
    s2: list[Seconds | None]
    s3: list[Seconds | None]
    compound: list[str | None]
    life: list[int | None]
    stint: list[int | None]
    pos: list[int | None]
    pin: list[Seconds | None]
    pout: list[Seconds | None]
    vfl: list[float | None]
    """Speed at the finish line."""
    deleted: list[bool | None] = Field(alias="del")
    ff1G: list[bool | None]
    qs: list[str | None] | None = None


class _Changes(Source):
    Time: list[Seconds]
    Status: list[str]


class _About(Source):
    Key: int
    StartDate: datetime
    GmtOffset: str

    def starts_at(self) -> datetime:
        hours, minutes, _ = self.GmtOffset.removeprefix("-").split(":")
        offset = timedelta(hours=int(hours), minutes=int(minutes))
        zone = timezone(-offset if self.GmtOffset.startswith("-") else offset)
        return self.StartDate.replace(tzinfo=zone).astimezone(UTC)


class _Info(Source):
    t0_date: datetime | None
    total_laps: int | None
    track_status: _Changes
    session_status: _Changes
    session_info: _About


class _Notices(Source):
    time: list[datetime]
    msg: list[str]
    flag: list[str | None]
    dNum: list[int | None]
    lap: list[int | None]


class _Corners(Source):
    X: list[float]
    Y: list[float]
    CornerLabel: list[str]
    Rotation: float | None


class _Channels(Source):
    time: list[float | None]
    x: list[float | None]
    y: list[float | None]
    z: list[float | None]
    distance: list[float | None]
    speed: list[float | None]
    throttle: list[float | None]
    gear: list[float | None]
    brake: list[float | None]


class _Telemetry(Source):
    tel: _Channels


@dataclass(frozen=True)
class LapTrace:
    """What one car did during one lap, about eight samples a second."""

    driver: str
    lap: int
    clock_s: np.ndarray
    x_m: np.ndarray
    y_m: np.ndarray
    z_m: np.ndarray
    driven_m: np.ndarray
    """Distance since the start of the lap, added up from speed. It drifts by a few percent."""
    speed_kph: np.ndarray
    throttle_pct: np.ndarray
    gear: np.ndarray
    braking: np.ndarray


@dataclass(frozen=True)
class SessionHeader:
    """Enough about a session to place it in the season."""

    key: int
    """F1's own number for the session. OpenF1 uses it too."""
    day: str
    """Date in UTC. A night race in Las Vegas is a day later than on the local calendar."""


@dataclass(frozen=True)
class TimingSource:
    downloads: Downloads
    year: int

    def _url(self, event: str, session: SessionId, name: str) -> str:
        root = f"https://raw.githubusercontent.com/TracingInsights/{self.year}/main"
        folder = OTHER_FOLDERS.get((self.year, session), FOLDERS[session])
        return f"{root}/{event}/{folder}/{name}.json"

    def _read[M: BaseModel](self, shape: type[M], event: str, session: SessionId, name: str) -> M:
        return _parse(shape, self.downloads.require(self._url(event, session, name)))

    def events(self) -> list[str]:
        """The folder name of every weekend that has a race."""

        class Item(Source):
            path: str
            type: str

        class Tree(Source):
            truncated: bool
            tree: list[Item]

        url = f"https://api.github.com/repos/TracingInsights/{self.year}/git/trees/main"
        found = TypeAdapter(Tree).validate_json(self.downloads.require(url))
        if found.truncated:
            raise ValueError(f"The list of weekends in {self.year} is cut short")
        return [i.path for i in found.tree if i.type == "tree" and i.path.endswith("Grand Prix")]

    def header(self, event: str, session: SessionId) -> SessionHeader:
        about = self._read(_Info, event, session, "session_info").session_info
        return SessionHeader(about.Key, about.starts_at().date().isoformat())

    def entries(self, event: str, session: SessionId) -> tuple[SourceEntry, ...]:
        """Everyone who took part, or nobody when the source lost their numbers or teams."""
        drivers = self._read(_Drivers, event, session, "drivers").drivers
        if any(None in (d.dn, d.fn, d.ln, d.team, d.tc) for d in drivers):
            return ()
        return tuple(
            SourceEntry(d.driver, d.dn, d.fn, d.ln, d.team, f"#{d.tc.lower()}") for d in drivers
        )

    def session(
        self, event: str, session: SessionId, entries: tuple[SourceEntry, ...]
    ) -> SourceSession:
        info = self._read(_Info, event, session, "session_info")
        corners = self._read(_Corners, event, session, "corners")
        status = info.session_status
        columns = self._read(_Laps, event, session, "session_laptimes")
        laps = _laps(columns)
        if session not in {"race", "sprint"}:
            laps = _without_copied_sectors(laps, columns)
        if session.endswith("qualifying") and all(lap.segment is None for lap in laps):
            laps = _with_segments(laps, _part_starts(status))
        return SourceSession(
            entries=entries,
            laps=laps,
            track_states=tuple(
                (at, TRACK_STATES[code])
                for at, code in zip(info.track_status.Time, info.track_status.Status, strict=True)
            ),
            stoppages=_stoppages(status),
            started_ms=status.Time[status.Status.index("Started")],
            ended_ms=max(status.Time),
            laps_planned=info.total_laps,
            notices=_notices(self._read(_Notices, event, session, "rcm"), info.t0_date),
            corners=tuple(
                Corner(label, x / 10, y / 10)
                for label, x, y in zip(corners.CornerLabel, corners.X, corners.Y, strict=True)
            ),
            rotation_deg=corners.Rotation,
        )

    def traces(self, event: str, session: SessionId, laps: tuple[SourceLap, ...]) -> list[LapTrace]:
        """Car positions for every lap the source has them for."""

        def one(lap: SourceLap) -> LapTrace | None:
            if lap.start_ms is None:
                return None
            body = self.downloads.get(self._url(event, session, f"{lap.driver}/{lap.lap}_tel"))
            return None if body is None else _trace(lap, _parse(_Telemetry, body).tel)

        with ThreadPoolExecutor(DOWNLOADS_AT_ONCE) as pool:
            return [trace for trace in pool.map(one, laps) if trace is not None]


def _parse[M: BaseModel](shape: type[M], body: bytes) -> M:
    # The source writes a missing value as the word "None" or as NaN.
    text = re.sub(rb'"None"|\bNaN\b', b"null", body)
    return shape.model_validate_json(text)


def _stoppages(status: _Changes) -> tuple[tuple[int, int], ...]:
    found, stopped = [], None
    for at, state in zip(status.Time, status.Status, strict=True):
        if state == "Aborted" and stopped is None:
            stopped = at
        elif state in {"Started", "Finished", "Finalised"} and stopped is not None:
            found.append((stopped, at))
            stopped = None
    return tuple(found)


def _laps(columns: _Laps) -> tuple[SourceLap, ...]:
    def row(i: int) -> SourceLap:
        tyre, segment = columns.compound[i], columns.qs[i] if columns.qs else None
        return SourceLap(
            driver=columns.drv[i],
            lap=columns.lap[i],
            start_ms=_on_clock(columns.lST[i]),
            end_ms=_on_clock(columns.sesT[i]),
            time_ms=columns.time[i],
            sectors_ms=(columns.s1[i], columns.s2[i], columns.s3[i]),
            tyre=None if tyre is None or tyre in NO_TYRE else tyre.lower(),
            tyre_age=columns.life[i],
            stint=columns.stint[i],
            position=columns.pos[i],
            pit_in_ms=_on_clock(columns.pin[i]),
            pit_out_ms=_on_clock(columns.pout[i]),
            deleted=columns.deleted[i],
            segment=None if segment is None else int(segment[-1]),
            end_invented=columns.ff1G[i] is True and columns.time[i] is None,
        )

    laps = [row(i) for i in range(len(columns.lap))]
    laps.sort(key=lambda row: (row.driver, row.lap))
    by_driver = groupby(laps, lambda row: row.driver)
    return tuple(
        _timed(lap)
        for _, rows in by_driver
        for lap in _without_overlaps(_with_whole_hours(_realigned(list(rows))))
    )


def _part_starts(status: _Changes) -> list[int]:
    """When Q1, Q2 and Q3 began. A start after a red flag is not a new part."""
    starts, is_over = [], True
    for at, state in zip(status.Time, status.Status, strict=True):
        if state == "Started" and is_over:
            starts.append(at)
            is_over = False
        elif state == "Finished":
            is_over = True
    return starts


def _with_segments(laps: tuple[SourceLap, ...], starts: list[int]) -> tuple[SourceLap, ...]:
    """From Baku 2024 on the source does not say for a while which part a lap belongs to. It is the
    last one that had begun when the lap ended. In the other sessions of 2024 to 2026 this is right
    for every lap with a time."""

    def segment(lap: SourceLap) -> int | None:
        at = lap.end_ms or lap.pit_out_ms or lap.start_ms
        return None if at is None else max(1, sum(start <= at for start in starts))

    if len(starts) != 3:
        return laps
    return tuple(replace(lap, segment=segment(lap)) for lap in laps)


def _without_copied_sectors(laps: tuple[SourceLap, ...], columns: _Laps) -> tuple[SourceLap, ...]:
    """When a car stops before the line, the feed can end its lap with the last sector of the lap
    before. No speed at the line gives it away: of 107,000 timed laps outside races from 2022 to
    2026, 21,000 have none, and none of those is an official best."""
    speeds = zip(columns.drv, columns.lap, columns.vfl, strict=True)
    unseen = {(driver, lap) for driver, lap, kph in speeds if kph is None}
    last_sector = {(lap.driver, lap.lap): lap.sectors_ms[2] for lap in laps}

    def is_copied(lap: SourceLap) -> bool:
        third = lap.sectors_ms[2]
        is_same = third is not None and third == last_sector.get((lap.driver, lap.lap - 1))
        return is_same and (lap.driver, lap.lap) in unseen

    return tuple(
        replace(lap, time_ms=None, sectors_ms=(*lap.sectors_ms[:2], None))
        if is_copied(lap)
        else lap
        for lap in laps
    )


def _without_overlaps(laps: list[SourceLap]) -> list[SourceLap]:
    """A lap ends where the next one begins. After a stoppage in qualifying the feed ends some
    up to half a second later than the car went out again. And when it missed a car at the line, as
    Stroll's in Spielberg 2021, one lap holds two and the next has no length."""

    def ended(lap: SourceLap, following: SourceLap, *, had_length: bool) -> SourceLap:
        if None in (lap.end_ms, following.start_ms):
            return lap
        over = lap.end_ms - following.start_ms
        is_end_late = lap.time_ms is None and over <= LATE_END_MS
        if over <= 0 or had_length and not is_end_late:
            return lap
        cut = replace(lap, end_ms=following.start_ms)
        # Unless the record says how long it took, the lap has the time of both.
        is_of_both = not had_length and (lap.time_ms is None or _is_as_long_as_its_time(lap))
        return replace(cut, time_ms=None, sectors_ms=(None, None, None)) if is_of_both else cut

    started = [_with_own_start(lap) for lap in laps]
    return [
        ended(lap, following, had_length=told.start_ms != told.end_ms)
        for lap, following, told in zip(started, started[1:], laps[1:], strict=False)
    ] + started[-1:]


def _is_as_long_as_its_time(lap: SourceLap) -> bool:
    if None in (lap.start_ms, lap.end_ms, lap.time_ms):
        return False
    return abs(lap.end_ms - lap.start_ms - lap.time_ms) <= FEED_ERROR_MS


def _with_own_start(lap: SourceLap) -> SourceLap:
    """The feed starts a lap in qualifying in Jeddah 2022 an hour after it ended. The lap time says
    when it really began."""
    if None in (lap.start_ms, lap.end_ms, lap.time_ms) or lap.start_ms < lap.end_ms:
        return lap
    left_pits_later = lap.pit_out_ms is not None and lap.pit_out_ms > lap.end_ms
    return replace(
        lap,
        start_ms=lap.end_ms - lap.time_ms,
        pit_out_ms=None if left_pits_later else lap.pit_out_ms,
    )


def _with_whole_hours(laps: list[SourceLap]) -> list[SourceLap]:
    """The official record writes no hours. The third lap in Japan 2022 holds a stoppage of two
    hours and says 9 minutes, so the hours come from the feed's clock."""

    def whole(before: SourceLap, lap: SourceLap) -> SourceLap:
        if None in (before.end_ms, lap.end_ms, lap.time_ms):
            return lap
        lost = lap.end_ms - before.end_ms - lap.time_ms
        hours = round(lost / HOUR_MS)
        if hours < 1 or abs(lost - hours * HOUR_MS) > FEED_ERROR_MS:
            return lap
        return replace(lap, time_ms=lap.time_ms + hours * HOUR_MS)

    return laps[:1] + [whole(before, lap) for before, lap in pairwise(laps)]


def _on_clock(at_ms: int | None) -> int | None:
    """In the third practice in Spain 2025 the source writes 0 for what the feed missed at first.
    Before 0 is a time like any other: some cars are on the track before the session begins."""
    return at_ms or None


def _realigned(laps: list[SourceLap]) -> list[SourceLap]:
    """Moves rows back to their own lap when the feed skipped one.

    Lap times come from the official record, everything else from the live feed. In Bahrain 2018 the
    feed missed a lap of five cars, so from there each row describes the lap after it. Sectors give
    it away: they add up to the next lap's time.
    """
    own = [_adds_up(row, row.time_ms) for row in laps]
    after = [_adds_up(row, following.time_ms) for row, following in pairwise(laps)]
    # One lap can match the next by chance. A skipped lap makes most of the rest match.
    skipped = next(
        (i for i in range(len(after)) if after[i] and not own[i] and sum(after[i:]) > sum(own[i:])),
        None,
    )
    if skipped is None:
        return laps
    nothing = replace(
        laps[skipped],
        sectors_ms=(None, None, None),
        pit_in_ms=None,
        pit_out_ms=None,
        deleted=None,
    )
    rows = [nothing, *laps[skipped:-1]]
    # The feed says how long each of these laps took, but puts them all a lap too early.
    moved = [
        _timed(
            replace(
                row,
                lap=lap.lap,
                time_ms=lap.time_ms,
                position=lap.position,
                # Tyres are counted apart from the laps, and they are on the right ones.
                tyre=lap.tyre,
                tyre_age=lap.tyre_age,
                stint=lap.stint,
            )
        )
        for lap, row in zip(laps[skipped:], rows, strict=True)
    ]
    return laps[:skipped] + [replace(lap, start_ms=None, end_ms=None) for lap in moved]


def _timed(lap: SourceLap) -> SourceLap:
    """Corrects a lap time the feed contradicts twice, by its sectors and by its clock.

    About one lap in 2,500 has a wrong time in the official record. Corrected this way, lap times
    add up to the official race time for 32 of the 39 drivers affected since 2018, instead of 7.
    """
    if lap.time_ms is None or None in (*lap.sectors_ms, lap.start_ms, lap.end_ms):
        return lap
    driven = lap.end_ms - lap.start_ms
    if _adds_up(lap, lap.time_ms) or not _adds_up(lap, driven):
        return lap
    return replace(lap, time_ms=sum(lap.sectors_ms))


def _adds_up(row: SourceLap, time_ms: int | None) -> bool:
    if time_ms is None or None in row.sectors_ms:
        return False
    return abs(sum(row.sectors_ms) - time_ms) <= ROUNDING_MS


def _notices(columns: _Notices, clock_zero: datetime | None) -> tuple[SourceNotice, ...]:
    def on_clock(at: datetime) -> int | None:
        return None if clock_zero is None else round((at - clock_zero).total_seconds() * 1000)

    return tuple(
        SourceNotice(
            at_ms=on_clock(at),
            lap=lap or None,  # The source writes 0 before the race.
            text=text.strip(),
            flag=None if flag is None else flag.lower().replace(" ", "-"),
            number=number,
        )
        for at, text, flag, number, lap in zip(
            columns.time, columns.msg, columns.flag, columns.dNum, columns.lap, strict=True
        )
    )


def _trace(lap: SourceLap, channels: _Channels) -> LapTrace:
    names = ("time", "x", "y", "z", "distance", "speed", "throttle", "gear", "brake")
    table = np.array([getattr(channels, name) for name in names], dtype=float)
    time, x, y, z, driven, speed, throttle, gear, brake = table[:, ~np.isnan(table).any(axis=0)]
    return LapTrace(
        driver=lap.driver,
        lap=lap.lap,
        clock_s=lap.start_ms / 1000 + time,
        x_m=x / 10,
        y_m=y / 10,
        z_m=z / 10,
        driven_m=driven,
        speed_kph=speed,
        throttle_pct=throttle,
        gear=gear,
        braking=brake,
    )
