"""OpenF1: official results the other sources lack, from 2023 on. https://openf1.org"""

from dataclasses import dataclass

from pydantic import TypeAdapter

from .download import Downloads
from .fields import PlaceOrNone, Seconds, Source
from .model import OfficialPracticeRow, OfficialQualifyingRow, SourceEntry


class _Driver(Source):
    driver_number: int
    name_acronym: str
    first_name: str
    last_name: str
    team_name: str
    team_colour: str


class _Best(Source):
    driver_number: int
    position: PlaceOrNone
    duration: Seconds | None


class _Segments(Source):
    driver_number: int
    position: PlaceOrNone
    duration: tuple[Seconds | None, Seconds | None, Seconds | None]


FIRST_YEAR = 2023


@dataclass(frozen=True)
class OpenF1Source:
    downloads: Downloads
    year: int

    def _read[M: Source](self, shape: type[M], name: str, session_key: int) -> list[M]:
        """The rows, or none for a session it does not know."""
        if self.year < FIRST_YEAR:
            return []
        url = f"https://api.openf1.org/v1/{name}?session_key={session_key}"
        body = self.downloads.get(url)
        return [] if body is None else TypeAdapter(list[shape]).validate_json(body)

    def entries(self, session_key: int) -> tuple[SourceEntry, ...]:
        return tuple(
            SourceEntry(
                d.name_acronym,
                d.driver_number,
                d.first_name,
                d.last_name,
                d.team_name,
                f"#{d.team_colour.lower()}",
            )
            for d in self._read(_Driver, "drivers", session_key)
        )

    def race(self, session_key: int) -> dict[int, tuple[int, int]]:
        """Place and time in milliseconds of every car that has both, by number."""
        rows = self._read(_Best, "session_result", session_key)
        return {
            r.driver_number: (r.position, r.duration) for r in rows if r.position and r.duration
        }

    def practice(self, session_key: int) -> tuple[OfficialPracticeRow, ...]:
        rows = self._read(_Best, "session_result", session_key)
        placed = sorted((r for r in rows if r.position is not None), key=lambda r: r.position)
        best = min((r.duration for r in placed if r.duration is not None), default=None)
        return tuple(
            OfficialPracticeRow(
                r.driver_number,
                r.position,
                # Whoever set no time is listed last, with the time of the leader.
                None if r.duration == best and r.position > 1 else r.duration,
            )
            for r in placed
        )

    def qualifying(self, session_key: int) -> tuple[OfficialQualifyingRow, ...]:
        rows = self._read(_Segments, "session_result", session_key)
        return tuple(
            OfficialQualifyingRow(r.driver_number, r.position, r.duration)
            for r in rows
            if r.position is not None
        )
