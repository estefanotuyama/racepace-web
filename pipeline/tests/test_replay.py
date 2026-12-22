"""Car positions, on a few real laps of Canada practice 2026."""

import zipfile
from itertools import accumulate
from pathlib import Path

import pytest

from pipeline.pack import pack_replay
from pipeline.sources import Downloads, TimingSource

POSITIONS = Path(__file__).parent / "positions.zip"
LAPS = {("VER", 13), ("VER", 14), ("BOT", 2), ("ANT", 6), ("ANT", 7)}


@pytest.fixture
def replay(downloads: Downloads) -> dict:
    zipfile.ZipFile(POSITIONS).extractall(downloads.folder)
    timing = TimingSource(downloads, 2026)
    source = timing.session("Canadian Grand Prix", "practice-1", ())
    laps = tuple(lap for lap in source.laps if (lap.driver, lap.lap) in LAPS)
    traces = timing.traces("Canadian Grand Prix", "practice-1", laps)
    return pack_replay(source, traces, year=2026, weekend="canadian", session="practice-1")


def runs(replay: dict, driver: str) -> list[dict]:
    return next(car["runs"] for car in replay["cars"] if car["driver"] == driver)


def test_a_flying_lap_covers_the_track_once_from_line_to_line(replay):
    progress = [m for run in runs(replay, "VER") for m in accumulate(run["progressM"])]
    # The track is 4,361 m long, and he drove laps 13 and 14.
    assert replay["track"]["lengthM"] == pytest.approx(4361, rel=0.02)
    assert progress[-1] == pytest.approx(14 * replay["track"]["lengthM"], abs=60)


def test_a_car_that_lost_its_position_is_missing_not_parked(replay):
    # In the source Bottas stands on one spot for all of lap 2, at 150 km/h.
    assert [car["driver"] for car in replay["cars"]] == ["ANT", "VER"]


def test_a_lap_the_timing_screens_missed_does_not_send_a_car_around_the_track(replay):
    # Antonelli drove two laps while the screens counted one.
    steps = [abs(step) for run in runs(replay, "ANT") for step in run["progressM"][1:]]
    assert max(steps) < 100
