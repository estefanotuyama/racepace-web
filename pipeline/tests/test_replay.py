"""Car positions, on a few real laps of 2026."""

import zipfile
from itertools import accumulate, pairwise
from pathlib import Path

import pytest

from pipeline.pack import pack_replay
from pipeline.sources import Downloads, SessionId, TimingSource

POSITIONS = Path(__file__).parent / "positions.zip"
CANADA = {("VER", 12), ("VER", 13), ("VER", 14), ("BOT", 2), ("ANT", 6), ("ANT", 7), ("ALO", 31)}


def pack(
    downloads: Downloads, weekend: str, session: SessionId, wanted: set[tuple[str, int]]
) -> dict | None:
    """The replay of a session in which only the wanted laps were driven."""
    zipfile.ZipFile(POSITIONS).extractall(downloads.folder)
    timing, event = TimingSource(downloads, 2026), f"{weekend} Grand Prix"
    source = timing.session(event, session, ())
    laps = tuple(lap for lap in source.laps if (lap.driver, lap.lap) in wanted)
    traces = timing.traces(event, session, laps)
    return pack_replay(source, traces, year=2026, weekend=weekend.lower(), session=session)


@pytest.fixture
def replay(downloads: Downloads) -> dict:
    return pack(downloads, "Canadian", "practice-1", CANADA)


def runs(replay: dict, driver: str) -> list[dict]:
    return next(car["runs"] for car in replay["cars"] if car["driver"] == driver)


def test_a_flying_lap_covers_the_track_once_from_line_to_line(replay):
    progress = [m for run in runs(replay, "VER") for m in accumulate(run["progressM"])]
    # The track is 4,361 m long, and he drove laps 12 to 14.
    assert replay["track"]["lengthM"] == pytest.approx(4361, rel=0.02)
    assert progress[-1] == pytest.approx(14 * replay["track"]["lengthM"], abs=60)


def test_a_car_that_lost_its_position_is_missing_not_parked(replay):
    # In the source Bottas stands on one spot for all of lap 2, at 150 km/h.
    assert [car["driver"] for car in replay["cars"]] == ["ALO", "ANT", "VER"]


def test_a_lap_the_timing_screens_missed_does_not_send_a_car_around_the_track(replay):
    # Antonelli drove two laps while the screens counted one.
    steps = [abs(step) for run in runs(replay, "ANT") for step in run["progressM"][1:]]
    assert max(steps) < 100


def test_a_car_turning_into_the_pits_is_not_driven_backwards(replay):
    # The source moves Alonso back 46 m at the end of lap 31, while he drives at 115 km/h.
    for run in runs(replay, "ALO"):
        progress, speed = accumulate(run["progressM"]), accumulate(run["speedKph"])
        at_speed = [m for m, kph in zip(progress, speed, strict=True) if kph > 100]
        assert all(later >= earlier - 10 for earlier, later in pairwise(at_speed))


def test_cars_that_reach_the_line_late_are_not_shown(downloads):
    # When Norris ends lap 24 in Austria, the source has him 115 m short of the line, at 230 km/h.
    # With lap 25 gone too, one lap of three is left, and that is not a replay.
    laps = {("NOR", 23), ("NOR", 24), ("NOR", 25)}
    assert pack(downloads, "Austrian", "race", laps) is None


def test_a_car_that_lost_its_speed_is_still_found_on_the_track(downloads):
    # Ocon's speed adds up to 2,430 m on lap 5, less than half of Shanghai's 5,451 m. Before lap 4
    # the source puts him in a garage 557 m from the track, where there is none.
    replay = pack(downloads, "Chinese", "qualifying", {("OCO", 4), ("OCO", 5)})
    progress = [m for run in runs(replay, "OCO") for m in accumulate(run["progressM"])]
    left = [m for run in runs(replay, "OCO") for m in accumulate(run["leftM"])]

    assert progress[-1] == pytest.approx(5 * 5451, rel=0.02)
    assert max(map(abs, left)) < 110
