"""What a source tells us, in our words. Nothing outside this folder knows a source's own names."""

from dataclasses import dataclass
from datetime import datetime
from typing import Literal

SessionId = Literal[
    "practice-1",
    "practice-2",
    "practice-3",
    "sprint-qualifying",
    "sprint",
    "qualifying",
    "race",
]
TrackState = Literal["green", "yellow", "safety-car", "virtual-safety-car", "red"]
Outcome = Literal["finished", "retired", "disqualified", "not-classified", "did-not-start"]


@dataclass(frozen=True)
class SourceEntry:
    driver: str
    number: int
    first_name: str
    last_name: str
    team_name: str
    team_colour: str


@dataclass(frozen=True)
class SourceLap:
    driver: str
    lap: int
    start_ms: int | None
    end_ms: int | None
    time_ms: int | None
    sectors_ms: tuple[int | None, int | None, int | None]
    tyre: str | None
    tyre_age: int | None
    stint: int | None
    position: int | None
    pit_in_ms: int | None
    pit_out_ms: int | None
    deleted: bool | None
    segment: int | None
    end_invented: bool
    """The car stopped, and the source filled in when the lap "ended"."""


@dataclass(frozen=True)
class SourceNotice:
    at_ms: int | None
    lap: int | None
    text: str
    flag: str | None
    number: int | None


@dataclass(frozen=True)
class Corner:
    label: str
    x_m: float
    y_m: float


@dataclass(frozen=True)
class SourceSession:
    entries: tuple[SourceEntry, ...]
    laps: tuple[SourceLap, ...]
    track_states: tuple[tuple[int, TrackState], ...]
    """When the track changed state, and to what."""
    stoppages: tuple[tuple[int, int], ...]
    """From each red flag until the session ran again, or was called off."""
    started_ms: int
    ended_ms: int
    laps_planned: int | None
    notices: tuple[SourceNotice, ...]
    corners: tuple[Corner, ...]
    rotation_deg: float | None


@dataclass(frozen=True)
class OfficialRaceRow:
    number: int
    team: str
    position: int
    outcome: Outcome
    classified: bool
    laps: int | None
    """None when the record has no count, as for the three disqualified in China 2025."""
    grid: int | None
    points: float
    time_ms: int | None
    settled: bool = False
    """Whether the second source decided, because the record contradicts itself."""


@dataclass(frozen=True)
class OfficialQualifyingRow:
    number: int
    position: int
    segments_ms: tuple[int | None, int | None, int | None]
    confirmed: bool = False
    """Whether a second source has the same times, or no place for somebody without any."""
    settled: bool = False
    """Whether the second source decided, because the record contradicts itself."""


@dataclass(frozen=True)
class OfficialPracticeRow:
    number: int
    position: int
    best_ms: int | None


@dataclass(frozen=True)
class SourceStanding:
    driver: str
    """The source's own name for the driver, which stays the same all year."""
    points: float
    wins: int


@dataclass(frozen=True)
class SourceTeamStanding:
    team: str
    points: float
    wins: int


@dataclass(frozen=True)
class OfficialRound:
    """One weekend as the official record has it."""

    round: int
    name: str
    date: str
    circuit: str
    city: str
    country: str
    starts: dict[SessionId, datetime | None]
    race: tuple[OfficialRaceRow, ...]
    sprint: tuple[OfficialRaceRow, ...]
    """Empty when the weekend has none."""
    driver_numbers: dict[str, int]
    """Car number in the race, by the source's own driver name."""
    drivers: tuple[SourceStanding, ...]
    teams: tuple[SourceTeamStanding, ...]
