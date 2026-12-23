"""Compares car positions with the lap clock, which comes from a different measurement."""

from collections import Counter
from itertools import accumulate

import numpy as np

from ..pack import LAPS_COVERED, MOVED_BACK_M, NEAR_LINE_M, PIT_ENTRY_S
from .report import Check

SHARE_NEAR = 0.99
TOP_SPEED_KPH = 380
LONGEST_STEP_M = 100
"""In a quarter of a second. Far more than a car covers, because the source places cars unevenly."""

type Paths = dict[str, list[tuple[int, np.ndarray]]]
"""By driver: the first frame of each run, and progress in metres from there."""


def check_replay(replay: dict, session: dict) -> list[Check]:
    paths = _unpack(replay)
    return [
        _coverage(replay, paths, session),
        _finish_line(replay, paths, session),
        _lengths(replay),
    ]


def _coverage(replay: dict, paths: Paths, session: dict) -> Check:
    lapped = [lap for lap in session["laps"] if lap["endMs"] is not None]

    def is_seen(lap: dict) -> bool:
        """When it ends, or when the car reaches the pits."""
        moments = [lap["endMs"]]
        if lap["pitInMs"] is not None:
            moments.append(lap["pitInMs"] - PIT_ENTRY_S * 1000)
        return any(_progress_at(replay, paths, lap["driver"], at) is not None for at in moments)

    unseen = Counter(lap["driver"] for lap in lapped if not is_seen(lap))
    share = 1 - unseen.total() / len(lapped)
    problems = () if share >= LAPS_COVERED else (f"only {share:.1%} of laps have a position",)
    lost = ", ".join(f"{driver} {laps}" for driver, laps in unseen.most_common())
    note = f"{len(lapped)} laps" + (f", lost by the source: {lost}" if lost else "")
    return Check("laps have car positions", problems, note)


def _finish_line(replay: dict, paths: Paths, session: dict) -> Check:
    length = replay["track"]["lengthM"]
    errors = []
    for lap in session["laps"]:
        # Where the feed missed the start of a lap, it missed a visit to the pits at its end too.
        if None in (lap["startMs"], lap["endMs"]) or lap["pitInMs"] is not None:
            continue
        progress = _progress_at(replay, paths, lap["driver"], lap["endMs"])
        if progress is not None:
            errors.append(abs(progress - lap["lap"] * length))
    near = np.mean(np.array(errors) <= NEAR_LINE_M)
    note = f"typically {np.median(errors):.0f} m off, 99% within {np.percentile(errors, 99):.0f} m"
    problems = () if near >= SHARE_NEAR else (f"only {near:.1%} of laps end near the line",)
    return Check("cars are at the finish line when a lap ends", problems, note)


def _lengths(replay: dict) -> Check:
    problems = [
        f"{car['driver']} has series of different lengths"
        for car in replay["cars"]
        for run in car["runs"]
        if len({len(values) for name, values in run.items() if name != "startFrame"}) != 1
    ]
    return Check("every frame has every value", tuple(problems))


def check_movement(replay: dict) -> Check:
    """The source moves a car now and then in a way no car can."""
    problems, fastest, longest, backwards = [], 0, 0, 0
    for car in replay["cars"]:
        for run in car["runs"]:
            speed = max(accumulate(run["speedKph"]))
            fastest = max(fastest, speed)
            if speed > TOP_SPEED_KPH:
                problems.append(f"{car['driver']} reaches {speed} km/h")
            backwards += sum(step < -MOVED_BACK_M for step in run["progressM"][1:])
            step = max((abs(step) for step in run["progressM"][1:]), default=0)
            longest = max(longest, step)
            if step > LONGEST_STEP_M:
                problems.append(f"{car['driver']} moves {step} m in one frame")
    if backwards:
        problems.append(f"cars are moved back in {backwards} frames")
    note = f"top speed {fastest} km/h, longest step {longest} m"
    return Check("movement is possible", tuple(problems), note)


def _unpack(replay: dict) -> Paths:
    return {
        car["driver"]: [(run["startFrame"], np.cumsum(run["progressM"])) for run in car["runs"]]
        for car in replay["cars"]
    }


def _progress_at(replay: dict, paths: Paths, driver: str, clock_ms: int) -> float | None:
    frame = (clock_ms - replay["startMs"]) / 1000 * replay["framesPerSecond"]
    for start, progress in paths.get(driver, []):
        if start - 1 <= frame <= start + len(progress):
            return float(np.interp(frame, np.arange(start, start + len(progress)), progress))
    return None
