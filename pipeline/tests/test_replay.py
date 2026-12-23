"""Car positions, on a few real laps."""

import zipfile
from itertools import accumulate
from pathlib import Path

import pytest

from pipeline.pack import pack_replay
from pipeline.sources import Downloads, SessionId, TimingSource

POSITIONS = Path(__file__).parent / "positions.zip"
CANADA = {
    ("VER", 12),
    ("VER", 13),
    ("VER", 14),
    ("BOT", 2),
    ("ANT", 6),
    ("ANT", 7),
    ("ALO", 31),
    ("PER", 28),
}


def pack(
    downloads: Downloads,
    weekend: str,
    session: SessionId,
    wanted: set[tuple[str, int]],
    year: int = 2026,
) -> dict | None:
    """The replay of a session in which only the wanted laps were driven."""
    zipfile.ZipFile(POSITIONS).extractall(downloads.folder)
    timing, event = TimingSource(downloads, year), f"{weekend} Grand Prix"
    source = timing.session(event, session, ())
    laps = tuple(lap for lap in source.laps if (lap.driver, lap.lap) in wanted)
    traces = timing.traces(event, session, laps)
    return pack_replay(
        source, traces, year=year, weekend=weekend.lower().replace(" ", "-"), session=session
    )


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
    assert [car["driver"] for car in replay["cars"]] == ["ALO", "ANT", "PER", "VER"]


def test_a_lap_the_timing_screens_missed_does_not_send_a_car_around_the_track(replay):
    # Antonelli drove two laps while the screens counted one.
    steps = [abs(step) for run in runs(replay, "ANT") for step in run["progressM"][1:]]
    assert max(steps) < 100


def test_a_car_the_source_moves_back_at_the_pits_does_not_drive_backwards(replay):
    # Alonso moves back 46 m at 115 km/h on lap 31, and Pérez 36 m at 85 km/h on lap 28.
    for driver in ("ALO", "PER"):
        steps = [step for run in runs(replay, driver) for step in run["progressM"][1:]]
        assert min(steps) >= -10


def test_a_fall_over_several_samples_does_not_show_a_car_driving_backwards(downloads):
    # Tsunoda moves back in small steps on lap 14 in Qatar, together 11 m or more in a frame.
    replay = pack(downloads, "Qatar", "qualifying", {("VER", 21), ("TSU", 14)}, 2024)
    steps = [step for run in runs(replay, "TSU") for step in run["progressM"][1:]]
    assert min(steps) >= -10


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


def test_a_car_put_in_its_garage_at_the_pit_entry_drove_its_lap(downloads):
    # In 2019 the source does this to every car, so without these laps qualifying had no replay.
    replay = pack(downloads, "Bahrain", "qualifying", {("BOT", 4), ("BOT", 5)}, year=2019)
    assert replay is not None
    (run,) = runs(replay, "BOT")
    last_laps = sum(run["progressM"]) / replay["track"]["lengthM"]

    # Lap 5 ends in the pits, which begin at the line. The garage is not in the replay.
    assert last_laps == pytest.approx(5, abs=0.03)


def test_a_car_that_never_left_the_line_did_not_drive_the_lap(downloads):
    # The clock gives Piastri a lap of 91 s in Miami, while the source has him in his garage.
    assert pack(downloads, "Miami", "practice-1", {("LEC", 36), ("PIA", 11)}) is None


def test_the_track_is_drawn_from_a_lap_that_closes(downloads):
    # Russell's fastest lap in Japan ends 39 m past where it began. Drawn from it, the track held
    # that stretch twice, and every car was lost there.
    laps = {("RUS", 14), ("ALB", 6), ("ALB", 7)}
    replay = pack(downloads, "Japanese", "practice-1", laps)
    ends = int((2_183_171 - replay["startMs"]) / 250)  # When Albon ends lap 6.

    (run,) = [
        run
        for run in runs(replay, "ALB")
        if run["startFrame"] <= ends < run["startFrame"] + len(run["progressM"])
    ]
    progress = list(accumulate(run["progressM"]))[ends - run["startFrame"]]
    assert progress == pytest.approx(6 * replay["track"]["lengthM"], abs=60)


def test_a_replay_starts_with_the_session(downloads):
    # Lawson's lap 2 in Mexico City began 14 s before the session, by the clock of the source.
    replay = pack(downloads, "Mexico City", "practice-3", {("LAW", 2), ("LAW", 4)})
    assert runs(replay, "LAW")[0]["startFrame"] == 0
