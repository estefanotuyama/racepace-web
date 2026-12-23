"""Builds the replay file: where every car was, four times a second."""

from collections import Counter
from dataclasses import dataclass, fields, replace
from itertools import groupby

import numpy as np

from ..sources import LapTrace, SessionId, SourceLap, SourceSession
from .version import FORMAT_VERSION

FRAMES_PER_SECOND = 4
LINE_STEP_M = 5
SEARCH_SHARE = 0.12
"""How far around the lap to look for a car, either side of its own distance counter."""
CLOSED_M = 20
"""How far the lap that draws the track may end from where it began. In 108 of 113 sessions of 2026
the fastest lap is within 15 m, and in the others 24 m or more."""
SHORTEST_LAP_M = 3000
"""Monaco, the shortest, is 3,337 m. The source leaves some cars standing for a whole lap."""
NEAR_LINE_M = 60
"""How far a car may be from the finish line when a lap begins or ends: 0.7 s at full speed."""
LAPS_COVERED = 0.85
"""The source may lose two or three cars of a field. With fewer it is not a replay."""
PIT_ENTRY_S = 15
"""Until 2019 the source puts a car in its garage from up to 13 s before the pit entry."""
OFF_TRACK_M = 150
"""Pit lanes run up to 105 m from the line. Further away is where the source puts cars it lost."""
HOLE_S = 3
LEAP_M, LEAP_M_PER_S = 40, 120
"""A longer hole, or a leap no car can make between two samples, starts a new run. Cars leap when
the timing screens miss a lap: the lap count changes and the car stays where it was."""
DRIVING_KPH = 100
BACKWARDS_M = 1
MOVED_BACK_M = 10
"""In one frame, which is 144 km/h in reverse. Smaller steps can be a spin, a car being pushed or
positions that wobble, mostly by less than 5 m."""
FROZEN_S, FROZEN_DRIVEN_M, FROZEN_MOVED_M = 3, 60, 2
"""Over this long, a car that drove this far but moved less than this has lost its position."""


@dataclass(frozen=True)
class TrackLine:
    """The line around the lap, starting at the finish line."""

    points: np.ndarray
    """x, y, z in metres, evenly spaced."""
    length_m: float

    @property
    def step_m(self) -> float:
        return self.length_m / len(self.points)

    def place(self, x: np.ndarray, y: np.ndarray, near_m: np.ndarray) -> tuple[np.ndarray, ...]:
        """Distance along the line and metres left of it, for points near a known distance.

        Looking only nearby keeps a car off a piece of track that passes close to its own.
        Distances can be below zero or beyond one lap, just before and after the finish line.
        """
        count = len(self.points)
        reach = int(count * SEARCH_SHARE)
        around = np.arange(-reach, reach + 1)
        nodes = np.rint(near_m / self.step_m).astype(int)[:, None] + around
        spots = self.points[nodes % count]
        apart = (spots[..., 0] - x[:, None]) ** 2 + (spots[..., 1] - y[:, None]) ** 2
        best = np.take_along_axis(nodes, apart.argmin(axis=1)[:, None], axis=1)[:, 0]
        here = self.points[best % count]
        ahead = self.points[(best + 1) % count] - self.points[(best - 1) % count]
        along = ahead[:, :2] / np.linalg.norm(ahead[:, :2], axis=1)[:, None]
        dx, dy = x - here[:, 0], y - here[:, 1]
        return (
            best * self.step_m + dx * along[:, 0] + dy * along[:, 1],
            dy * along[:, 0] - dx * along[:, 1],
        )


def pack_replay(
    source: SourceSession,
    traces: list[LapTrace],
    *,
    year: int,
    weekend: str,
    session: SessionId,
) -> dict | None:
    """None when the source places the cars wrongly, or not at all, for too much of the session."""
    line = track_line(source.laps, traces)
    if line is None:
        return None
    start_s = source.started_ms / 1000
    lap_of = {(lap.driver, lap.lap): lap for lap in source.laps}
    sound = [
        trace
        for trace in (_on_track(trace, line) for trace in _without_lost_cars(traces))
        if _is_on_time(trace, lap_of[trace.driver, trace.lap], line)
    ]
    if _share_seen(sound, traces, lap_of) < LAPS_COVERED:
        return None
    by_driver = groupby(sorted(sound, key=lambda t: (t.driver, t.lap)), lambda t: t.driver)
    cars = [
        {"driver": driver, "runs": _runs(list(laps), line, start_s)} for driver, laps in by_driver
    ]
    return {
        "formatVersion": FORMAT_VERSION,
        "year": year,
        "weekend": weekend,
        "session": session,
        "framesPerSecond": FRAMES_PER_SECOND,
        "startMs": source.started_ms,
        "track": _track(source, line),
        "cars": [car for car in cars if car["runs"]],
    }


def track_line(laps: tuple[SourceLap, ...], traces: list[LapTrace]) -> TrackLine | None:
    """The path of the fastest full lap that closes. The source puts every car on the same line.
    None when it has no such lap, as in the first practice in Mexico City 2025."""
    trace_of = {
        (trace.driver, trace.lap): trace
        for trace in traces
        if 0 < trace.clock_s.size == _with_position(trace).clock_s.size
        and np.hypot(trace.x_m[-1] - trace.x_m[0], trace.y_m[-1] - trace.y_m[0]) <= CLOSED_M
        and np.hypot(np.diff(trace.x_m), np.diff(trace.y_m)).sum() >= SHORTEST_LAP_M
    }
    timed = [
        lap
        for lap in laps
        if lap.time_ms is not None
        and lap.pit_in_ms is None
        and lap.pit_out_ms is None
        and (lap.driver, lap.lap) in trace_of
    ]
    if not timed:
        return None
    fastest = min(timed, key=lambda lap: lap.time_ms)
    trace = trace_of[fastest.driver, fastest.lap]
    path = np.stack([trace.x_m, trace.y_m, trace.z_m], axis=1)
    path = np.vstack([path, path[:1]])
    driven = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(path[:, :2], axis=0), axis=1))])
    length = float(driven[-1])
    at = np.linspace(0, length, round(length / LINE_STEP_M), endpoint=False)
    points = np.stack([np.interp(at, driven, path[:, axis]) for axis in range(3)], axis=1)
    return TrackLine(points, length)


def _track(source: SourceSession, line: TrackLine) -> dict:
    corners = []
    for corner in source.corners:
        apart = np.hypot(line.points[:, 0] - corner.x_m, line.points[:, 1] - corner.y_m)
        corners.append(
            {
                "label": corner.label,
                "trackM": round(float(apart.argmin() * line.step_m), 1),
                "xM": round(corner.x_m, 1),
                "yM": round(corner.y_m, 1),
            }
        )
    return {
        "lengthM": round(line.length_m, 1),
        "line": np.round(line.points, 1).tolist(),
        "rotationDeg": source.rotation_deg,
        "corners": corners,
    }


def _runs(laps: list[LapTrace], line: TrackLine, start_s: float) -> list[dict]:
    placed = [_place(lap, line) for lap in laps]
    samples = np.stack(
        [
            np.concatenate([lap.clock_s for lap in laps]) - start_s,
            np.concatenate(
                [
                    (lap.lap - 1) * line.length_m + along
                    for lap, (along, _) in zip(laps, placed, strict=True)
                ]
            ),
            np.concatenate([left for _, left in placed]),
            np.concatenate([lap.speed_kph for lap in laps]),
            np.concatenate([lap.throttle_pct for lap in laps]),
            np.concatenate([lap.gear for lap in laps]),
            np.concatenate([lap.braking for lap in laps]),
        ]
    )
    # Laps overlap by a sample where one ends and the next begins.
    samples = samples[:, samples[0] > np.maximum.accumulate(np.r_[-1, samples[0][:-1]])]
    # Still far from the line: neither distance found the car.
    samples = samples[:, np.abs(samples[2]) <= OFF_TRACK_M]
    stretches = [
        part
        for stretch in _without_holes(samples)
        for forward in _without_holes(_forward(stretch))
        for part in _without_moves_back(forward)
    ]
    return [_run(stretch) for stretch in stretches if _frames(stretch).size > 0]


def _without_holes(samples: np.ndarray) -> list[np.ndarray]:
    clock, progress = np.diff(samples[0]), np.diff(samples[1])
    leaps = np.abs(progress) > LEAP_M + LEAP_M_PER_S * clock
    holes = np.flatnonzero((clock > HOLE_S) | leaps) + 1
    return [stretch for stretch in np.split(samples, holes, axis=1) if stretch.size > 0]


def _forward(stretch: np.ndarray) -> np.ndarray:
    """Without the samples that put a car behind where it already was while driving at speed."""
    progress, speed = stretch[1], stretch[3]
    behind = progress < np.maximum.accumulate(progress) - BACKWARDS_M
    return stretch[:, ~(behind & (speed > DRIVING_KPH))]


def _without_moves_back(stretch: np.ndarray) -> list[np.ndarray]:
    """At some pit entries the source moves a car back to where the pit lane begins. A new run
    starts there, because one run would show it driving backwards."""
    clock, progress = stretch[0], stretch[1]
    a_frame_ago = np.interp(clock[1:] - 1 / FRAMES_PER_SECOND, clock, progress)
    back = np.maximum(a_frame_ago, progress[:-1]) - progress[1:]
    # A fall over a few samples can show only in the frames, which lie between them.
    frames = _frames(stretch) / FRAMES_PER_SECOND
    shown = np.diff(np.rint(np.interp(frames, clock, progress)))
    before_fall = frames[:-1][shown < -MOVED_BACK_M] if frames.size else frames
    cuts = [
        np.flatnonzero(back > MOVED_BACK_M) + 1,
        np.searchsorted(clock, before_fall, side="right"),
    ]
    return np.split(stretch, np.union1d(*cuts), axis=1)


def _without_lost_cars(traces: list[LapTrace]) -> list[LapTrace]:
    """Leaves out a car the source lost for most of its driving. It would only be seen parked."""
    driving, seen = Counter(), Counter()
    kept = [_with_position(trace) for trace in traces]
    for before, after in zip(traces, kept, strict=True):
        driving[before.driver] += int((before.speed_kph > DRIVING_KPH).sum())
        seen[before.driver] += int((after.speed_kph > DRIVING_KPH).sum())
    return [trace for trace in kept if seen[trace.driver] >= driving[trace.driver] / 2]


def _is_on_time(trace: LapTrace, lap: SourceLap, line: TrackLine) -> bool:
    """Whether the car is seen at the finish line when the lap clock says so.

    In some sessions the positions run seconds early or late. An end on the grid, in the pit lane or
    where a car stopped is not at the line, so it says nothing.
    """
    if trace.clock_s.size == 0:
        return False
    along, _ = _place(trace, line)
    off = []
    if lap.lap > 1 and lap.pit_out_ms is None:
        off.append(along[0])
    if lap.pit_in_ms is None and not lap.end_invented:
        # The feed counts two laps as one now and then. A car that never left the line drove none.
        driven = max(1, round(along[-1] / line.length_m))
        off.append(along[-1] - driven * line.length_m)
    return all(abs(metres) <= NEAR_LINE_M for metres in off)


def _share_seen(
    sound: list[LapTrace], traces: list[LapTrace], lap_of: dict[tuple[str, int], SourceLap]
) -> float:
    """How many laps still have a position when they end, or when the car reaches the pits."""
    ends = {(lap.driver, lap.lap): lap.clock_s[-1] for lap in traces if lap.clock_s.size}

    def is_seen(trace: LapTrace) -> bool:
        pit_in_ms = lap_of[trace.driver, trace.lap].pit_in_ms
        last_s = trace.clock_s[-1]
        reached_pits = pit_in_ms is not None and last_s >= pit_in_ms / 1000 - PIT_ENTRY_S
        return reached_pits or last_s == ends[trace.driver, trace.lap]

    return sum(is_seen(trace) for trace in sound) / len(traces)


def _place(lap: LapTrace, line: TrackLine) -> tuple[np.ndarray, ...]:
    """The source loses the speed of some cars for most of a lap, and the distance with it. They are
    then looked for by the distance between their positions."""
    along, left = line.place(lap.x_m, lap.y_m, lap.driven_m)
    if (np.abs(left) <= OFF_TRACK_M).all():
        return along, left
    moved = np.hypot(np.diff(lap.x_m), np.diff(lap.y_m))
    return line.place(lap.x_m, lap.y_m, lap.driven_m[0] + np.cumsum(np.r_[0, moved]))


def _on_track(trace: LapTrace, line: TrackLine) -> LapTrace:
    apart = np.hypot(line.points[:, :1] - trace.x_m, line.points[:, 1:2] - trace.y_m)
    return _only(trace, apart.min(axis=0) <= OFF_TRACK_M)


def _with_position(lap: LapTrace) -> LapTrace:
    """Without the samples where the source left a moving car standing on the map."""
    later = np.searchsorted(lap.clock_s, lap.clock_s + FROZEN_S).clip(max=lap.clock_s.size - 1)
    drove = lap.driven_m[later] - lap.driven_m
    moved = np.hypot(lap.x_m[later] - lap.x_m, lap.y_m[later] - lap.y_m)
    edges = np.zeros(lap.clock_s.size + 1, dtype=int)
    frozen = np.flatnonzero((drove > FROZEN_DRIVEN_M) & (moved < FROZEN_MOVED_M))
    np.add.at(edges, frozen, 1)
    np.add.at(edges, later[frozen] + 1, -1)
    return _only(lap, np.cumsum(edges[:-1]) == 0)


def _only(lap: LapTrace, kept: np.ndarray) -> LapTrace:
    samples = {f.name: getattr(lap, f.name)[kept] for f in fields(lap) if f.type is np.ndarray}
    return replace(lap, **samples)


def _frames(stretch: np.ndarray) -> np.ndarray:
    # The replay begins when the session does. The source can have cars on the clock before that.
    first = max(0, stretch[0, 0] * FRAMES_PER_SECOND)
    return np.arange(np.ceil(first), np.floor(stretch[0, -1] * FRAMES_PER_SECOND) + 1)


def _run(stretch: np.ndarray) -> dict:
    clock, progress, left, speed, throttle, gear, braking = stretch
    frames = _frames(stretch)
    at = frames / FRAMES_PER_SECOND
    before = np.searchsorted(clock, at, side="right") - 1
    return {
        "startFrame": int(frames[0]),
        "progressM": _series(np.interp(at, clock, progress)),
        "leftM": _series(np.interp(at, clock, left)),
        "speedKph": _series(np.interp(at, clock, speed)),
        "throttlePct": _series(np.clip(np.interp(at, clock, throttle), 0, 100)),
        "gear": _series(gear[before]),
        "braking": _series(braking[before]),
    }


def _series(values: np.ndarray) -> list[int]:
    whole = np.rint(values).astype(int)
    return np.diff(whole, prepend=0).tolist()
