"""The official record: calendar, results and championship points, from Jolpica.

Read from the service, not from a mirror. In 2026 a mirror kept Monaco as it was before third place
became seventh, months later. https://github.com/jolpica/jolpica-f1
"""

from collections import defaultdict
from dataclasses import dataclass, replace
from datetime import datetime

from pydantic import BaseModel, Field

from .download import Downloads
from .fields import MinutesSeconds, Source
from .model import (
    OfficialQualifyingRow,
    OfficialRaceRow,
    OfficialRound,
    Outcome,
    SessionId,
    SourceStanding,
    SourceTeamStanding,
)

ROOT = "https://api.jolpi.ca/ergast/f1"
PAGE = 100
"""The service sends at most this many rows at once."""
OUTCOMES: dict[str, Outcome] = {
    "R": "retired",
    "D": "disqualified",
    "E": "disqualified",
    "N": "not-classified",
    "W": "did-not-start",
    "F": "did-not-start",
}


class _When(Source):
    date: str
    time: str | None = None

    def utc(self) -> datetime | None:
        return None if self.time is None else datetime.fromisoformat(f"{self.date}T{self.time}")


class _Location(Source):
    locality: str
    country: str


class _Circuit(Source):
    circuitName: str
    Location: _Location


class _Driver(Source):
    driverId: str


class _Team(Source):
    constructorId: str


class _RaceTime(Source):
    millis: int


class _Finisher(Source):
    number: int
    position: int
    positionText: str
    points: float
    grid: int
    laps: int
    status: str
    Time: _RaceTime | None = None
    Driver: _Driver
    Constructor: _Team


class _Qualifier(Source):
    number: int
    position: int
    Q1: MinutesSeconds = None
    Q2: MinutesSeconds = None
    Q3: MinutesSeconds = None


class _Race(_When):
    round: int
    raceName: str
    Circuit: _Circuit
    FirstPractice: _When | None = None
    SecondPractice: _When | None = None
    ThirdPractice: _When | None = None
    SprintQualifying: _When | None = None
    Sprint: _When | None = None
    Qualifying: _When | None = None
    Results: list[_Finisher] = []
    SprintResults: list[_Finisher] = []
    QualifyingResults: list[_Qualifier] = []


class _RaceTable(Source):
    Races: list[_Race]


class _DriverStanding(Source):
    points: float
    wins: int
    Driver: _Driver


class _TeamStanding(Source):
    points: float
    wins: int
    Constructor: _Team


class _Standings(Source):
    DriverStandings: list[_DriverStanding] = []
    ConstructorStandings: list[_TeamStanding] = []


class _StandingsTable(Source):
    StandingsLists: list[_Standings] = Field(min_length=1, max_length=1)


class _RaceData(Source):
    total: int
    RaceTable: _RaceTable


class _StandingsData(Source):
    total: int
    StandingsTable: _StandingsTable


class _Races(Source):
    MRData: _RaceData


class _Points(Source):
    MRData: _StandingsData


@dataclass(frozen=True)
class OfficialSource:
    downloads: Downloads
    year: int

    def _read[M: BaseModel](self, shape: type[M], name: str, skip: int = 0) -> M:
        url = f"{ROOT}/{self.year}/{name}/?format=json&limit={PAGE}&offset={skip}"
        return shape.model_validate_json(self.downloads.require(url))

    def rounds(self) -> tuple[OfficialRound, ...]:
        calendar = self._read(_Races, "races").MRData
        races = calendar.RaceTable.Races
        if len(races) != calendar.total:
            raise ValueError(f"The calendar lists {len(races)} of {calendar.total} rounds")
        results, sprints = self._finishers("results"), self._finishers("sprint")
        return tuple(self._round(race, results[race.round], sprints[race.round]) for race in races)

    def _finishers(self, name: str) -> dict[int, list[_Finisher]]:
        """A whole season by round. A page can end in the middle of a race."""
        found: dict[int, list[_Finisher]] = defaultdict(list)
        skip, total = 0, 1
        while skip < total:
            page = self._read(_Races, name, skip).MRData
            for race in page.RaceTable.Races:
                found[race.round] += [*race.Results, *race.SprintResults]
            skip, total = skip + PAGE, page.total
        return found

    def qualifying(self, round: int) -> tuple[OfficialQualifyingRow, ...] | None:
        """The result, or None when the record has the order but no times."""
        (race,) = self._read(_Races, f"{round}/qualifying").MRData.RaceTable.Races
        rows = race.QualifyingResults
        if all(row.Q1 is None for row in rows):
            return None
        return _in_order(
            [
                OfficialQualifyingRow(row.number, row.position, (row.Q1, row.Q2, row.Q3))
                for row in rows
            ]
        )

    def _round(
        self, race: _Race, results: list[_Finisher], sprint: list[_Finisher]
    ) -> OfficialRound:
        drivers = self._read(_Points, f"{race.round}/driverstandings").MRData.StandingsTable
        teams = self._read(_Points, f"{race.round}/constructorstandings").MRData.StandingsTable
        starts: dict[SessionId, _When | None] = {
            "practice-1": race.FirstPractice,
            "practice-2": race.SecondPractice,
            "practice-3": race.ThirdPractice,
            "sprint-qualifying": race.SprintQualifying,
            "sprint": race.Sprint,
            "qualifying": race.Qualifying,
            "race": race,
        }
        return OfficialRound(
            round=race.round,
            name=race.raceName,
            date=race.date,
            circuit=race.Circuit.circuitName,
            city=race.Circuit.Location.locality,
            country=race.Circuit.Location.country,
            starts={name: when.utc() for name, when in starts.items() if when is not None},
            race=tuple(_row(finisher) for finisher in results),
            sprint=tuple(_row(finisher) for finisher in sprint),
            driver_numbers={row.Driver.driverId: row.number for row in results},
            drivers=tuple(
                SourceStanding(row.Driver.driverId, row.points, row.wins)
                for row in drivers.StandingsLists[0].DriverStandings
            ),
            teams=tuple(
                SourceTeamStanding(row.Constructor.constructorId, row.points, row.wins)
                for row in teams.StandingsLists[0].ConstructorStandings
            ),
        )


def _in_order(rows: list[OfficialQualifyingRow]) -> tuple[OfficialQualifyingRow, ...]:
    """In Imola 2025 the record has two cars in 16th place. Then the times decide: first by the last
    part somebody has a time in, and then by that time."""
    if [row.position for row in rows] == list(range(1, len(rows) + 1)):
        return tuple(rows)

    def by_time(row: OfficialQualifyingRow) -> tuple:
        first, second, third = row.segments_ms
        reached = [third is None, second is None, first is None]
        return (*reached, third or second or first or 0)

    ordered = sorted(rows, key=by_time)
    return tuple(replace(row, position=place) for place, row in enumerate(ordered, start=1))


def _row(row: _Finisher) -> OfficialRaceRow:
    classified = row.positionText.isdigit()
    if classified:
        finished = row.status in {"Finished", "Lapped"} or row.status.startswith("+")
        outcome: Outcome = "finished" if finished else "retired"
    else:
        outcome = OUTCOMES[row.positionText]
    return OfficialRaceRow(
        number=row.number,
        team=row.Constructor.constructorId,
        position=row.position,
        outcome=outcome,
        classified=classified,
        # Somebody disqualified after the flag is listed with 0 laps, which is no count.
        laps=None if outcome == "disqualified" and row.laps == 0 else row.laps,
        grid=row.grid or None,
        points=row.points,
        time_ms=None if row.Time is None else row.Time.millis,
    )
