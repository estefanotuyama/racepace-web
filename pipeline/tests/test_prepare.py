import json
from pathlib import Path

import pytest

from pipeline.prepare import prepare

SESSIONS = {
    "a normal race with a penalty after the finish": (2026, "abu-dhabi/race"),
    "a race stopped by a red flag": (2026, "mexico-city/race"),
    "a wet sprint with missing lap times": (2026, "singapore/sprint"),
    "a race whose clock and teams have holes": (2018, "bahrain/race"),
    "a wet qualifying stopped twice, without official times": (2026, "sao-paulo/qualifying"),
    "a practice without teams": (2026, "canadian/practice-1"),
    "a race two cars never started": (2026, "australian/race"),
    "a qualifying a driver left without a time": (2026, "australian/qualifying"),
    "a qualifying with a driver disqualified": (2026, "miami/qualifying"),
    "a qualifying whose last laps ended in the pits": (2026, "bahrain/qualifying"),
    "a race with a time penalty replaced by a drive-through": (2026, "monaco/race"),
    "a race whose disqualified have no official laps": (2025, "chinese/race"),
    "a race with a penalty for a penalty": (2025, "sao-paulo/race"),
    "a qualifying with two cars in one place": (2025, "emilia-romagna/qualifying"),
    "a qualifying somebody took part in by mistake": (2025, "bahrain/qualifying"),
    "a practice with the leader's time for who had none": (2025, "canadian/practice-2"),
    "a practice whose clock misses the start": (2025, "spanish/practice-3"),
    "a practice whose sectors are off": (2025, "las-vegas/practice-1"),
    "a qualifying with a word for a place": (2026, "singapore/qualifying"),
    "a qualifying with two cars disqualified, without a second source": (
        2019,
        "azerbaijan/qualifying",
    ),
    "a qualifying with a lap that ended after the red flag": (2019, "canadian/qualifying"),
    "a race with a wrong lap time that looks like a skipped lap": (2019, "german/race"),
    "a race with a clock a fifth of a second off": (2019, "belgian/race"),
    "a qualifying with laps that end half a second late": (2019, "italian/qualifying"),
    "a race whose disqualified were a lap behind": (2019, "japanese/race"),
    "a race with half the clocks late from the first lap": (2019, "mexican/race"),
    "a race with a penalty served in a quick stop, of a team that lost points": (
        2020,
        "british/race",
    ),
    "a qualifying with a driver in another team for a weekend": (2020, "sakhir/qualifying"),
    "a sprint with its old name": (2021, "british/sprint"),
    "a race with a mistyped time in the record": (2021, "azerbaijan/race"),
    "a race with a car missed at the line": (2021, "styrian/race"),
    "a race that ended behind the safety car": (2021, "belgian/race"),
    "a qualifying with a time the record lacks": (2021, "french/qualifying"),
    "a qualifying with a best lap the feed missed": (2021, "italian/qualifying"),
    "a qualifying with laps that end after the next began": (2021, "azerbaijan/qualifying"),
    "a qualifying with a lap that copies a sector": (2022, "emilia-romagna/qualifying"),
    "a qualifying with a lap that starts after its end": (2022, "saudi-arabian/qualifying"),
    "a qualifying one car missed, without a second source": (2022, "miami/qualifying"),
    "a qualifying with times taken away after a review": (2022, "austrian/qualifying"),
    "a race stopped for two hours": (2022, "japanese/race"),
    "a sprint whose record has two times wrong": (2023, "azerbaijan/sprint"),
    "a sprint qualifying with its old name, and a car too slow for a place": (
        2023,
        "qatar/sprint-qualifying",
    ),
    "a qualifying whose laps have no part, and a disqualified car in its old place": (
        2024,
        "azerbaijan/qualifying",
    ),
    "a qualifying with the time of Q3 in Q2": (2024, "sao-paulo/qualifying"),
    "a race that never says a penalty was served": (2024, "mexico-city/race"),
    "a race with a penalty and a red flag": (2024, "sao-paulo/race"),
    "a sprint with a penalty served where nobody changed tyres": (2024, "miami/sprint"),
    "a race with a stop and go penalty": (2024, "qatar/race"),
    "a race whose disqualified has a place and a time": (2024, "belgian/race"),
    "a wet practice without times for some": (2024, "japanese/practice-2"),
}


def published(folder: Path, year: int, place: str) -> dict:
    season = json.loads((folder / f"{year}.json").read_text())
    weekend_id, _, session_id = place.partition("/")
    weekend = next(w for w in season["weekends"] if w["id"] == weekend_id)
    files = next(s for s in weekend["sessions"] if s["id"] == session_id)["files"]
    return json.loads((folder / files["session"]).read_text())


def of(rows: list[dict], driver: str) -> dict:
    return next(row for row in rows if row["driver"] == driver)


@pytest.mark.parametrize(("year", "place"), SESSIONS.values(), ids=SESSIONS)
def test_awkward_sessions_match_the_official_result(downloads, tmp_path, year, place):
    report = prepare(downloads, tmp_path / "out", year, [place])

    assert [c for checks in report.checks.values() for c in checks if not c.passed] == []
    assert published(tmp_path / "out", year, place)["laps"]


def test_a_penalty_after_the_finish_is_kept_apart_from_the_gap_on_the_road(downloads, tmp_path):
    prepare(downloads, tmp_path, 2026, ["abu-dhabi/race"])
    result = published(tmp_path, 2026, "abu-dhabi/race")["result"]

    # Officially Norris is fifth, 13.790 s back. He crossed fourth, ahead of Russell's 9.533 s.
    norris, russell = of(result, "NOR"), of(result, "RUS")
    assert (norris["position"], norris["gapMs"], norris["penaltyMs"]) == (5, 13_790, 5_000)
    assert norris["roadGapMs"] < russell["roadGapMs"] == 9_533
    # Gasly served his in the pits, so nothing was added.
    assert of(result, "GAS")["penaltyMs"] == 0


def test_a_red_flag_lasts_until_the_restart(downloads, tmp_path):
    prepare(downloads, tmp_path, 2026, ["mexico-city/race"])
    race = published(tmp_path, 2026, "mexico-city/race")

    # The feed says the track is clear after two minutes. The race restarted after 39.
    (red,) = [i for i in race["intervals"] if i["state"] == "red"]
    assert (red["startMs"], red["endMs"]) == (7_048_360, 9_386_504)
    stopped = [lap for lap in race["laps"] if lap["driver"] == "VER" and "red" in lap["track"]]
    assert [lap["lap"] for lap in stopped] == [45, 46]


def test_a_lap_with_a_stoppage_carries_the_red_flag_for_every_car(downloads, tmp_path):
    prepare(downloads, tmp_path, 2026, ["mexico-city/race"])
    race = published(tmp_path, 2026, "mexico-city/race")

    # Bearman retired later, so he has no official race time and his clock was once built apart.
    long = [lap for lap in race["laps"] if (lap["timeMs"] or 0) > 30 * 60_000]
    assert "BEA" in {lap["driver"] for lap in long}
    assert all("red" in lap["track"] for lap in long)


def test_a_lap_with_a_stoppage_of_hours_has_its_full_time(downloads, tmp_path):
    prepare(downloads, tmp_path, 2022, ["japanese/race"])
    race = published(tmp_path, 2022, "japanese/race")

    # The record says 9:13.758 for Verstappen's third lap. The race stopped for 2:06:47 in it, and
    # his laps have to add up to his 3:01:44.004.
    laps = [lap["timeMs"] for lap in race["laps"] if lap["driver"] == "VER" and lap["timeMs"]]
    assert laps[2] == 7_753_758
    assert sum(laps) == 10_904_004
    # It ended after 28 laps of 53. The feed starts another one for him.
    assert [lap["lap"] for lap in race["laps"] if lap["driver"] == "VER"] == list(range(1, 29))


def test_a_wrong_lap_time_near_the_end_does_not_move_the_laps(downloads, tmp_path):
    prepare(downloads, tmp_path, 2019, ["german/race"])
    race = published(tmp_path, 2019, "german/race")
    laps = [lap for lap in race["laps"] if lap["driver"] == "KUB"][-2:]

    # The record says 1:19.062 for lap 63. Its sectors and the clock say 1:20.057, and with that his
    # laps add up to his official race time. By chance they are the time of lap 64 too.
    assert [lap["timeMs"] for lap in laps] == [80_057, 80_058]


def test_a_clock_that_is_late_all_race_gives_way_to_the_lap_times(downloads, tmp_path):
    prepare(downloads, tmp_path, 2019, ["mexican/race"])
    race = published(tmp_path, 2019, "mexican/race")
    first = {lap["driver"]: lap for lap in race["laps"] if lap["lap"] == 1}

    # Giovinazzi was lapped, so no official race time tells. The feed ends his first lap 0.7 s late.
    assert first["GIO"]["endMs"] - race["lightsOutMs"] == first["GIO"]["timeMs"] == 111_260


def test_a_car_missed_at_the_line_has_two_laps(downloads, tmp_path):
    prepare(downloads, tmp_path, 2021, ["styrian/race"])
    race = published(tmp_path, 2021, "styrian/race")
    laps = [lap for lap in race["laps"] if lap["driver"] == "STR"][3:5]

    # The feed has a fourth lap of 2:22.514 and a fifth of nothing.
    assert [lap["timeMs"] for lap in laps] == [71_308, 71_206]
    assert [lap["endMs"] - lap["startMs"] for lap in laps] == [71_308, 71_206]
    assert laps[0]["sectorsMs"] == [None, None, None]


def test_a_retired_car_has_no_end_on_its_last_lap(downloads, tmp_path):
    prepare(downloads, tmp_path, 2026, ["mexico-city/race"])
    laps = [
        lap
        for lap in published(tmp_path, 2026, "mexico-city/race")["laps"]
        if lap["driver"] == "STR"
    ]

    # Officially he completed 5 laps. The source adds two more with invented ends.
    assert [lap["endMs"] is None for lap in laps] == [False] * 5 + [True]


def test_a_race_whose_feed_clock_is_a_minute_off_still_gets_the_official_gaps(downloads, tmp_path):
    prepare(downloads, tmp_path, 2018, ["bahrain/race"])
    race = published(tmp_path, 2018, "bahrain/race")

    assert of(race["result"], "GAS")["roadGapMs"] == pytest.approx(62_234, abs=200)
    assert race["lacks"] == ["notice-times"]
    assert not any(entry["hasPositions"] for entry in race["entries"])


def test_new_tyres_start_on_the_lap_out_of_the_pits_after_the_feed_skipped_a_lap(
    downloads, tmp_path
):
    prepare(downloads, tmp_path, 2018, ["bahrain/race"])
    laps = [
        lap
        for lap in published(tmp_path, 2018, "bahrain/race")["laps"]
        if lap["driver"] == "VET" and lap["pitOutMs"] is not None
    ]

    # Vettel stopped once, on lap 18, and finished on the same soft tyres.
    assert [(lap["lap"], lap["tyre"], lap["tyreAgeLaps"]) for lap in laps] == [(19, "soft", 1)]


def test_a_team_that_lost_its_points_begins_again_from_zero(downloads, tmp_path):
    prepare(downloads, tmp_path, 2018, ["bahrain/race"])
    weekends = json.loads((tmp_path / "2018.json").read_text())["weekends"]
    hungary, spa, last = (weekends[round - 1]["teams"] for round in (12, 13, 21))

    def points(teams: list[dict]) -> int:
        return next(row["points"] for row in teams if row["team"] == "force_india")

    # Officially Force India has 52 points in 2018 and is seventh, between McLaren and Sauber.
    assert (points(hungary), points(spa), points(last)) == (59, 18, 52)
    assert [row["team"] for row in last][5:8] == ["mclaren", "force_india", "sauber"]


def test_teams_lost_by_one_source_come_from_the_other(downloads, tmp_path):
    prepare(downloads, tmp_path, 2026, ["canadian/practice-1"])
    entries = published(tmp_path, 2026, "canadian/practice-1")["entries"]

    assert of(entries, "HAM")["team"] == "ferrari"


def test_a_driver_without_a_time_has_laps_but_no_place(downloads, tmp_path):
    prepare(downloads, tmp_path, 2026, ["australian/qualifying"])
    qualifying = published(tmp_path, 2026, "australian/qualifying")

    # Officially 19 drivers have a place. Verstappen stopped on his second lap.
    assert len(qualifying["result"]) == 19
    assert "VER" not in {row["driver"] for row in qualifying["result"]}
    assert [lap["lap"] for lap in qualifying["laps"] if lap["driver"] == "VER"] == [1, 2]


@pytest.mark.parametrize(
    ("official", "check"),
    [
        # Bottas set a time in Q1. Without his row, nobody says where he finished.
        (lambda rows: rows[:-1], "everyone who drove is in the result"),
        # Bortoleto was tenth. A disqualified driver is last.
        (
            lambda rows: [
                r | {"Q1": "", "Q2": "", "Q3": ""} if r["number"] == "5" else r for r in rows
            ],
            "best laps match the official times",
        ),
        # Colapinto was the last of the sixteen in Q2, and has a time in it.
        (
            lambda rows: [r | {"Q2": ""} if r["number"] == "43" else r for r in rows],
            "best laps match the official times",
        ),
        # His best lap in Q1 took 1:21.200, and another one 1:22.247.
        (
            lambda rows: [r | {"Q1": "1:22.247"} if r["number"] == "43" else r for r in rows],
            "best laps match the official times",
        ),
        # Nobody in 13th place, and everybody behind it one place too low.
        (
            lambda rows: [
                r | {"position": str(int(r["position"]) + (int(r["position"]) >= 13))} for r in rows
            ],
            "everyone who drove is in the result",
        ),
        # The last four went out in Q1, all with a time.
        (
            lambda rows: rows[:-4] + [r | {"Q1": "", "Q2": "", "Q3": ""} for r in rows[-4:]],
            "best laps match the official times",
        ),
    ],
)
def test_a_hole_in_the_official_qualifying_is_caught(downloads, tmp_path, official, check):
    (page,) = downloads.folder.glob("api.jolpi.ca/ergast/f1/2026/1/qualifying/*")
    record = json.loads(page.read_text())
    (race,) = record["MRData"]["RaceTable"]["Races"]
    race["QualifyingResults"] = official(race["QualifyingResults"])
    page.write_text(json.dumps(record))
    report = prepare(downloads, tmp_path / "out", 2026, ["australian/qualifying"])

    failed = [c.name for c in report.checks["australian/qualifying"] if not c.passed]
    assert failed == [check]


def test_only_laps_whose_time_was_taken_away_count_as_deleted(downloads, tmp_path):
    prepare(downloads, tmp_path, 2025, ["emilia-romagna/qualifying", "bahrain/qualifying"])
    imola = published(tmp_path, 2025, "emilia-romagna/qualifying")
    bahrain = published(tmp_path, 2025, "bahrain/qualifying")

    def deleted(session: dict, driver: str) -> list[int]:
        return [lap["lap"] for lap in session["laps"] if lap["driver"] == driver and lap["deleted"]]

    # Bearman's fastest lap ended as the red flag came out. Without it he is behind Lawson.
    assert deleted(imola, "BEA") == [8]
    assert [of(imola["result"], driver)["position"] for driver in ("LAW", "BEA")] == [16, 19]
    # Hulkenberg's lap 8 was over the track limits. That was seen after Q2, where he drove two more.
    assert deleted(bahrain, "HUL") == [8, 13, 16]


def test_a_lap_that_stopped_before_the_line_has_no_time(downloads, tmp_path):
    prepare(downloads, tmp_path, 2022, ["emilia-romagna/qualifying"])
    imola = published(tmp_path, 2022, "emilia-romagna/qualifying")

    # Sainz went off on his last lap in Q2, faster until then than his official 1:18.990.
    last = [lap for lap in imola["laps"] if lap["driver"] == "SAI"][-1]
    assert (last["timeMs"], last["sectorsMs"][2]) == (None, None)
    assert of(imola["result"], "SAI")["segmentsMs"] == [79_305, 78_990, None]


def test_a_time_taken_away_without_a_second_source_has_to_be_known(downloads, tmp_path):
    prepare(downloads, tmp_path, 2022, ["austrian/qualifying"])
    spielberg = published(tmp_path, 2022, "austrian/qualifying")

    # Perez reached Q3, and then lost his best lap in Q2 and everything after it.
    lost = [lap for lap in spielberg["laps"] if lap["deleted"] and lap["segment"] > 1]
    assert {lap["segment"] for lap in lost if lap["driver"] == "PER"} == {2, 3}
    assert of(spielberg["result"], "PER")["position"] == 13

    # Another car in the same situation is refused.
    (page,) = downloads.folder.glob("api.jolpi.ca/ergast/f1/2022/11/qualifying/*")
    record = json.loads(page.read_text())
    (race,) = record["MRData"]["RaceTable"]["Races"]
    (row,) = [r for r in race["QualifyingResults"] if r["position"] == "9"]
    row["Q3"] = ""
    page.write_text(json.dumps(record))
    report = prepare(downloads, tmp_path / "again", 2022, ["austrian/qualifying"])
    failed = [c.name for c in report.checks["austrian/qualifying"] if not c.passed]
    assert failed == ["best laps match the official times"]


def test_a_hole_that_two_sources_share_is_not_a_time_taken_away(downloads, tmp_path):
    # Colapinto was the last of the sixteen in Q2. Verstappen has no row, so there are nineteen.
    (page,) = downloads.folder.glob("api.jolpi.ca/ergast/f1/2026/1/qualifying/*")
    page.write_text(page.read_text().replace("1:21.270", ""))
    (other,) = downloads.folder.glob("api.openf1.org/v1/session_result*11230*")
    rows = json.loads(other.read_text())
    of_colapinto = next(row for row in rows if row["driver_number"] == 43)
    of_colapinto["duration"][1] = None
    other.write_text(json.dumps(rows))
    report = prepare(downloads, tmp_path / "out", 2026, ["australian/qualifying"])

    failed = [c.name for c in report.checks["australian/qualifying"] if not c.passed]
    assert failed == ["best laps match the official times"]


def test_a_lap_faster_than_the_official_best_is_refused(downloads, tmp_path):
    (page,) = downloads.folder.glob(
        "**/2026/main/Australian Grand Prix/Qualifying/session_laptimes.json"
    )
    table = json.loads(page.read_text())
    row = next(
        i for i, at in enumerate(zip(table["drv"], table["lap"], strict=True)) if at == ("COL", 5)
    )
    table["time"][row], table["s1"][row] = 80.0, None
    page.write_text(json.dumps(table))
    report = prepare(downloads, tmp_path / "out", 2026, ["australian/qualifying"])

    failed = [c.name for c in report.checks["australian/qualifying"] if not c.passed]
    assert failed == ["best laps match the official times"]


@pytest.mark.parametrize(
    ("year", "round", "place", "car", "times"),
    [
        # Perez is known to have lost laps in Q2 and Q3. Here his time in Q1 is missing too.
        (2022, 11, "austrian/qualifying", "11", {"Q1": ""}),
        # Bearman's best lap was taken away. The best of the others took 1:16.077, not 1:16.936.
        (2025, 7, "emilia-romagna/qualifying", "87", {"Q1": "1:16.936"}),
        # Leclerc's best lap of Q1 is not in the feed. It took 1:21.219.
        (2021, 14, "italian/qualifying", "16", {"Q1": ""}),
        (2021, 14, "italian/qualifying", "16", {"Q1": "1:20.000"}),
    ],
)
def test_a_known_case_excuses_no_other_official_time(
    downloads, tmp_path, year, round, place, car, times
):
    (page,) = downloads.folder.glob(f"api.jolpi.ca/ergast/f1/{year}/{round}/qualifying/*")
    record = json.loads(page.read_text())
    (race,) = record["MRData"]["RaceTable"]["Races"]
    next(row for row in race["QualifyingResults"] if row["number"] == car).update(times)
    page.write_text(json.dumps(record))
    report = prepare(downloads, tmp_path / "out", year, [place])

    failed = [c.name for c in report.checks[place] if not c.passed]
    assert failed == ["best laps match the official times"]


def test_a_lap_after_a_restart_keeps_its_time_when_the_next_is_in_it(downloads, tmp_path):
    # After a red flag the feed starts a lap at the restart, and the record counts the stoppage in.
    (page,) = downloads.folder.glob("**/2021/main/Azerbaijan*/Race/session_laptimes.json")
    table = json.loads(page.read_text())
    rows = {at: i for i, at in enumerate(zip(table["drv"], table["lap"], strict=True))}
    first, second = rows["HAM", 49], rows["HAM", 50]
    table["sesT"][first] = table["lST"][second] = table["sesT"][second]
    page.write_text(json.dumps(table))
    prepare(downloads, tmp_path, 2021, ["azerbaijan/race"])

    laps = published(tmp_path, 2021, "azerbaijan/race")["laps"]
    lap = next(lap for lap in laps if (lap["driver"], lap["lap"]) == ("HAM", 49))
    assert lap["timeMs"] == lap["endMs"] - lap["startMs"] == 2_184_844


def test_two_qualifying_laps_in_one_have_no_time(downloads, tmp_path):
    # As in Spielberg, but nobody says how long the first of the two took.
    (page,) = downloads.folder.glob(
        "**/2021/main/French Grand Prix/Qualifying/session_laptimes.json"
    )
    table = json.loads(page.read_text())
    rows = {at: i for i, at in enumerate(zip(table["drv"], table["lap"], strict=True))}
    third, fourth = rows["HAM", 3], rows["HAM", 4]
    table["sesT"][third] = table["lST"][fourth] = table["sesT"][fourth]
    table["time"][third] += table["time"][fourth]
    page.write_text(json.dumps(table))
    prepare(downloads, tmp_path, 2021, ["french/qualifying"])

    laps = published(tmp_path, 2021, "french/qualifying")["laps"]
    lap = next(lap for lap in laps if (lap["driver"], lap["lap"]) == ("HAM", 3))
    assert (lap["timeMs"], lap["endMs"] - lap["startMs"]) == (None, 91_692)
    assert lap["sectorsMs"] == [None, None, None]


def test_a_car_the_timing_source_leaves_out_is_in_the_team_of_that_weekend(downloads, tmp_path):
    # Russell drove a Mercedes in Sakhir 2020 only. Here the source leaves him out of qualifying.
    (page,) = downloads.folder.glob("**/2020/main/Sakhir Grand Prix/Qualifying/drivers.json")
    drivers = json.loads(page.read_text())
    drivers["drivers"] = [row for row in drivers["drivers"] if row["driver"] != "RUS"]
    page.write_text(json.dumps(drivers))
    prepare(downloads, tmp_path, 2020, ["sakhir/qualifying"])

    entries = published(tmp_path, 2020, "sakhir/qualifying")["entries"]
    assert of(entries, "RUS")["team"] == "mercedes"


def test_a_best_lap_the_feed_missed_excuses_no_other_hole(downloads, tmp_path):
    # Leclerc's best lap of Q1 is known to be missing. Here the feed also lost the one that is left.
    (page,) = downloads.folder.glob(
        "**/2021/main/Italian Grand Prix/Qualifying/session_laptimes.json"
    )
    table = json.loads(page.read_text())
    row = next(
        i for i, at in enumerate(zip(table["drv"], table["lap"], strict=True)) if at == ("LEC", 2)
    )
    table["time"][row] = None
    page.write_text(json.dumps(table))
    report = prepare(downloads, tmp_path / "out", 2021, ["italian/qualifying"])

    failed = [c.name for c in report.checks["italian/qualifying"] if not c.passed]
    assert failed == ["best laps match the official times"]


def test_one_car_with_wrong_sectors_is_refused(downloads, tmp_path):
    (page,) = downloads.folder.glob("**/2026/main/Abu Dhabi Grand Prix/Race/session_laptimes.json")
    table = json.loads(page.read_text())
    table["s1"] = [
        s + 1 if driver == "PIA" and isinstance(s, float) else s
        for driver, s in zip(table["drv"], table["s1"], strict=True)
    ]
    page.write_text(json.dumps(table))
    report = prepare(downloads, tmp_path / "out", 2026, ["abu-dhabi/race"])

    failed = [c.name for c in report.checks["abu-dhabi/race"] if not c.passed]
    assert failed == ["few sectors are wrong"]


def test_a_source_with_wrong_sectors_in_every_lap_is_refused(downloads, tmp_path):
    (page,) = downloads.folder.glob("**/2026/main/Abu Dhabi Grand Prix/Race/session_laptimes.json")
    table = json.loads(page.read_text())
    table["s1"] = [s + 1 if isinstance(s, float) else s for s in table["s1"]]
    page.write_text(json.dumps(table))
    report = prepare(downloads, tmp_path / "out", 2026, ["abu-dhabi/race"])

    failed = [c.name for c in report.checks["abu-dhabi/race"] if not c.passed]
    assert failed == ["few sectors are wrong"]


def test_a_penalty_that_was_served_settles_no_other(downloads, tmp_path):
    # Leclerc serves 5 s, the stewards look at it again and leave it, and 10 s are still open.
    (page,) = downloads.folder.glob("**/2026/main/Abu Dhabi Grand Prix/Race/rcm.json")
    table = json.loads(page.read_text())
    for text in (
        "FIA STEWARDS: 5 SECOND TIME PENALTY FOR CAR 16 (LEC) - TRACK LIMITS",
        "FIA STEWARDS: PENALTY SERVED - 5 SECOND TIME PENALTY FOR CAR 16 (LEC) - TRACK LIMITS",
        "FIA STEWARDS: 10 SECOND TIME PENALTY FOR CAR 16 (LEC) - CAUSING A COLLISION",
        "FIA STEWARDS: INCIDENT INVOLVING CAR 16 (LEC) REVIEWED NO FURTHER INVESTIGATION"
        " - FAILING TO SERVE TIME PENALTY CORRECTLY",
    ):
        for column in table.values():
            column.append(column[-1])
        table["msg"][-1], table["dNum"][-1] = text, "16"
    page.write_text(json.dumps(table))
    report = prepare(downloads, tmp_path / "out", 2026, ["abu-dhabi/race"])

    (failed,) = [c for c in report.checks["abu-dhabi/race"] if not c.passed]
    assert failed.problems == ("LEC still owed 10000 ms, result has 0",)


def test_a_penalty_nobody_announced_as_served_needs_a_long_stop(downloads, tmp_path):
    # Verstappen got 10 s twice in Mexico City, and his only stop took 21 s more than a quick one.
    # Here he leaves the pits 10 s earlier.
    (page,) = downloads.folder.glob("**/2024/main/Mexico City*/Race/session_laptimes.json")
    table = json.loads(page.read_text())
    rows = list(zip(table["drv"], table["pout"], strict=True))
    row = next(i for i, (driver, out) in enumerate(rows) if driver == "VER" and out != "None")
    table["pout"][row] -= 10
    page.write_text(json.dumps(table))
    report = prepare(downloads, tmp_path / "out", 2024, ["mexico-city/race"])

    (failed,) = [c for c in report.checks["mexico-city/race"] if not c.passed]
    assert failed.problems == ("VER still owed 20000 ms, result has 0",)


def test_a_stop_and_go_does_not_serve_another_penalty(downloads, tmp_path):
    # Norris stopped for 10 s in Qatar as a penalty. Here he also has 5 s for something else.
    (page,) = downloads.folder.glob("**/2024/main/Qatar Grand Prix/Race/rcm.json")
    table = json.loads(page.read_text())
    row = next(i for i, text in enumerate(table["msg"]) if "STOP" in text and "(NOR)" in text)
    for column in table.values():
        column.insert(row, column[row])
    table["msg"][row] = "5 SECOND TIME PENALTY FOR CAR 4 (NOR) - TRACK LIMITS"
    page.write_text(json.dumps(table))
    report = prepare(downloads, tmp_path / "out", 2024, ["qatar/race"])

    (failed,) = [c for c in report.checks["qatar/race"] if not c.passed]
    assert failed.problems == ("NOR still owed 5000 ms, result has 0",)


def test_driving_through_the_pits_does_not_make_an_ordinary_stop_long(downloads, tmp_path):
    # In Qatar the field drove through the pits behind the safety car, 5 s quicker than a stop. Here
    # Piastri gets 5 s before his only stop, an ordinary one of 27.7 s.
    (page,) = downloads.folder.glob("**/2024/main/Qatar Grand Prix/Race/rcm.json")
    table = json.loads(page.read_text())
    row = next(i for i, text in enumerate(table["msg"]) if "PENALTY FOR CAR 44 (HAM)" in text)
    for column in table.values():
        column.insert(row + 1, column[row])
    table["time"][row + 1] = table["time"][row].replace("16:26", "16:40")
    table["msg"][row + 1] = "5 SECOND TIME PENALTY FOR CAR 81 (PIA) - TRACK LIMITS"
    table["dNum"][row + 1] = "None"
    page.write_text(json.dumps(table))
    report = prepare(downloads, tmp_path / "out", 2024, ["qatar/race"])

    (failed,) = [c for c in report.checks["qatar/race"] if not c.passed]
    assert failed.problems == ("PIA still owed 5000 ms, result has 0",)


def test_waiting_for_a_restart_does_not_serve_a_penalty(downloads, tmp_path):
    # Here Hamilton gets 10 s in Brazil just before the red flag, which the official result lacks.
    (page,) = downloads.folder.glob("**/2024/main/S*o Paulo Grand Prix/Race/rcm.json")
    table = json.loads(page.read_text())
    row = next(i for i, text in enumerate(table["msg"]) if text == "RED FLAG")
    for column in table.values():
        column.insert(row, column[row - 1])
    table["msg"][row] = "10 SECOND TIME PENALTY FOR CAR 44 (HAM) - CAUSING A COLLISION"
    page.write_text(json.dumps(table))
    report = prepare(downloads, tmp_path / "out", 2024, ["sao-paulo/race"])

    (failed,) = [c for c in report.checks["sao-paulo/race"] if not c.passed]
    assert failed.problems == ("HAM still owed 10000 ms, result has 0",)


@pytest.mark.parametrize(
    ("year", "place", "key", "car", "change"),
    [
        # Bearman lost his best lap in Imola, and kept a time.
        (2025, "emilia-romagna/qualifying", 9983, 87, {"position": None}),
        # Albon has his time of Q3 in Q2 as well.
        (2024, "sao-paulo/qualifying", 9627, 23, {"duration": [None, None, None]}),
        # Hamilton was second.
        (2024, "japanese/practice-2", 9490, 44, {"duration": None}),
    ],
)
def test_a_hole_in_the_second_source_is_caught(downloads, tmp_path, year, place, key, car, change):
    (page,) = downloads.folder.glob(f"api.openf1.org/v1/session_result*{key}*")
    rows = json.loads(page.read_text())
    row = next(row for row in rows if row["driver_number"] == car)
    row.update(change)
    page.write_text(json.dumps(rows))
    report = prepare(downloads, tmp_path / "out", year, [place])

    assert not report.passed


@pytest.mark.parametrize(
    "change",
    [
        # Russell and Sainz are swapped, and both have points.
        {63: {"position": 5}, 55: {"position": 4}},
        # Bottas gets 5 s and loses a place to Norris. The record has both right.
        {77: {"position": 17, "duration": 2052.584}, 4: {"position": 16}},
        # Ocon gets 10 s, and stays last.
        {31: {"duration": 2068.288}},
    ],
)
def test_the_second_source_settles_only_what_the_record_has_wrong(downloads, tmp_path, change):
    # The record of the sprint in Baku has less time for Russell and Hamilton than for cars ahead.
    (page,) = downloads.folder.glob("api.openf1.org/v1/session_result*9069*")
    rows = json.loads(page.read_text())
    for row in rows:
        row.update(change.get(row["driver_number"], {}))
    page.write_text(json.dumps(rows))
    report = prepare(downloads, tmp_path / "out", 2023, ["azerbaijan/sprint"])

    failed = [c.name for c in report.checks["azerbaijan/sprint"] if not c.passed]
    assert "official times are in order" in failed


def test_a_lapped_car_behind_a_slower_one_is_refused(downloads, tmp_path):
    # Camara was lapped in Abu Dhabi and finished behind Sainz. Here his time is 5 s shorter.
    for page in downloads.folder.glob("api.jolpi.ca/ergast/f1/2026/results/*"):
        page.write_text(page.read_text().replace('"5284208"', '"5279208"'))
    second = downloads.folder / "api.openf1.org/v1/session_result%3Fsession_key%3D11436"
    second.write_text("[]")
    report = prepare(downloads, tmp_path / "out", 2026, ["abu-dhabi/race"])

    failed = [c.name for c in report.checks["abu-dhabi/race"] if not c.passed]
    assert "official times are in order" in failed


def test_nobody_is_disqualified_for_missing_in_the_second_source(downloads, tmp_path):
    # Lawson shares 16th place with Bearman in the record. He had only been moved up to it.
    (page,) = downloads.folder.glob("api.openf1.org/v1/session_result*9983*")
    rows = [row for row in json.loads(page.read_text()) if row["driver_number"] != 30]
    page.write_text(json.dumps(rows))
    prepare(downloads, tmp_path, 2025, ["emilia-romagna/qualifying"])

    lawson = of(published(tmp_path, 2025, "emilia-romagna/qualifying")["result"], "LAW")
    assert (lawson["position"], lawson["segmentsMs"]) == (16, [76_379, None, None])


def test_the_disqualified_are_last_and_have_no_time(downloads, tmp_path):
    prepare(downloads, tmp_path, 2024, ["belgian/race", "azerbaijan/qualifying"])
    russell = of(published(tmp_path, 2024, "belgian/race")["result"], "RUS")
    gasly = of(published(tmp_path, 2024, "azerbaijan/qualifying")["result"], "GAS")

    # Russell crossed the line first in Spa. Gasly had a time in Q2 in Baku.
    assert (russell["outcome"], russell["position"], russell["timeMs"]) == (
        "disqualified",
        20,
        None,
    )
    assert (gasly["position"], gasly["segmentsMs"]) == (20, [None, None, None])


def test_a_drive_through_replaces_only_the_penalty_that_was_not_served(downloads, tmp_path):
    # Russell got 5 s in Monaco, did not serve it correctly and got a drive-through instead. Here he
    # also gets 10 s for something else, which the official result does not have.
    (page,) = downloads.folder.glob("**/2026/main/Monaco Grand Prix/Race/rcm.json")
    table = json.loads(page.read_text())
    row = next(i for i, text in enumerate(table["msg"]) if "PENALTY FOR CAR 63 (RUS)" in text) + 1
    for column in table.values():
        column.insert(row, column[row - 1])
    table["msg"][row] = (
        "FIA STEWARDS: 10 SECOND TIME PENALTY FOR CAR 63 (RUS) - CAUSING A COLLISION"
    )
    page.write_text(json.dumps(table))
    report = prepare(downloads, tmp_path / "out", 2026, ["monaco/race"])

    (failed,) = [c for c in report.checks["monaco/race"] if not c.passed]
    assert failed.problems == ("RUS still owed 10000 ms, result has 0",)


def test_nothing_is_published_when_a_check_fails(downloads, tmp_path):
    out = tmp_path / "out"
    prepare(downloads, out, 2026, ["abu-dhabi/race"])
    before = {path: path.read_bytes() for path in out.rglob("*.json")}

    # Lawson's official time, moved by one second.
    for page in downloads.folder.glob("api.jolpi.ca/ergast/f1/2026/results/*"):
        page.write_text(page.read_text().replace('"5343487"', '"5344487"'))
    report = prepare(downloads, out, 2026, ["abu-dhabi/race"])

    failed = [c.name for checks in report.checks.values() for c in checks if not c.passed]
    assert "finish times match the official times" in failed
    assert {path: path.read_bytes() for path in out.rglob("*.json")} == before


@pytest.mark.parametrize(
    ("page", "right", "wrong", "check"),
    [
        # Lawson's race time, 125 s more: one lap too many, not a penalty.
        ("results/*", '"5343487"', '"5468487"', "finish times match the official times"),
        # Antonelli's points after the last round.
        ("23/driverstandings/*", '"442"', '"441"', "points add up to the standings"),
    ],
)
def test_a_wrong_official_figure_is_caught(downloads, tmp_path, page, right, wrong, check):
    for path in downloads.folder.glob(f"api.jolpi.ca/ergast/f1/2026/{page}"):
        path.write_text(path.read_text().replace(right, wrong))
    report = prepare(downloads, tmp_path / "out", 2026, ["abu-dhabi/race"])

    assert check in [c.name for checks in report.checks.values() for c in checks if not c.passed]


def test_every_race_has_its_city_and_the_official_podium(downloads, tmp_path):
    prepare(downloads, tmp_path, 2026, ["abu-dhabi/race"])
    weekends = json.loads((tmp_path / "2026.json").read_text())["weekends"]

    # In Monaco third place changed months after the race.
    found = {w["city"]: w["podium"] for w in weekends if w["id"] in {"monaco", "abu-dhabi"}}
    assert found == {"Monte Carlo": ["ANT", "HAM", "HAD"], "Abu Dhabi": ["VER", "PIA", "ANT"]}


def test_a_season_without_its_last_round_is_refused(downloads, tmp_path):
    (weekends,) = downloads.folder.glob("api.github.com/repos/TracingInsights/2026/git/trees/main")
    weekends.write_text(weekends.read_text().replace("Abu Dhabi Grand Prix", "Abu Dhabi"))
    report = prepare(downloads, tmp_path / "out", 2026, ["mexico-city/race"])

    assert [c.name for c in report.checks["season"] if not c.passed] == [
        "every round is there once"
    ]


@pytest.mark.parametrize(
    ("weekend", "driver", "lap", "wrong_s"),
    [("Australian", "STR", 34, 20), ("Monaco", "LEC", 1, 1)],
    ids=["in the middle", "in the first lap, which moves the car all race"],
)
def test_a_wrong_lap_time_does_not_move_a_retired_car(
    downloads, tmp_path, weekend, driver, lap, wrong_s
):
    # They retired, so no official race time can confirm their laps.
    (page,) = downloads.folder.glob(f"**/2026/main/{weekend} Grand Prix/Race/session_laptimes.json")
    table = json.loads(page.read_text())
    row = list(zip(table["drv"], table["lap"], strict=True)).index((driver, lap))
    table["time"][row] += wrong_s
    page.write_text(json.dumps(table))
    place = f"{weekend.lower()}/race"
    report = prepare(downloads, tmp_path / "out", 2026, [place])

    failed = [c for c in report.checks[place] if not c.passed]
    assert [c.name for c in failed] == ["lap times match the clock"]
