"""Builds the season file: calendar, teams, and the championship after each round."""

import re
import unicodedata
from dataclasses import dataclass

from ..sources import OfficialRound, SourceEntry
from .version import FORMAT_VERSION


@dataclass(frozen=True)
class RaceWeekend:
    """One round, with the same weekend as the timing source has it."""

    official: OfficialRound
    event: str
    """The timing source's name for it."""
    entries: tuple[SourceEntry, ...]
    """Who raced on Sunday. Empty when the timing source lost them."""

    @property
    def id(self) -> str:
        return weekend_id(self.event)


def weekend_id(event: str) -> str:
    """'São Paulo Grand Prix' becomes 'sao-paulo'."""
    plain = unicodedata.normalize("NFKD", event).encode("ascii", "ignore").decode().lower()
    return re.sub(r"[^a-z0-9]+", "-", plain.removesuffix("grand prix")).strip("-")


def team_ids(weekends: list[RaceWeekend]) -> dict[str, str]:
    """Team id by the name the timing screens use, matched through the car numbers in each race."""
    found: dict[str, str] = {}
    for weekend in weekends:
        team_of = {row.number: row.team for row in weekend.official.race}
        for entry in weekend.entries:
            team = team_of.get(entry.number)
            if team is not None and found.setdefault(entry.team_name, team) != team:
                raise ValueError(f"{entry.team_name} is both {found[entry.team_name]} and {team}")
    return found


def pack_season(year: int, weekends: list[RaceWeekend], files: dict[str, dict]) -> dict:
    """`files` holds the published files by 'weekend/session'."""
    ids = team_ids(weekends)
    entries = [entry for weekend in weekends for entry in weekend.entries]
    colours = {ids[entry.team_name]: entry.team_colour for entry in entries}
    names = {ids[entry.team_name]: entry.team_name for entry in entries}
    drivers = {entry.driver: entry for entry in entries}
    return {
        "formatVersion": FORMAT_VERSION,
        "year": year,
        "teams": [{"id": id, "name": names[id], "colour": colours[id]} for id in sorted(names)],
        "drivers": [
            {"code": code, "firstName": entry.first_name, "lastName": entry.last_name}
            for code, entry in sorted(drivers.items())
        ],
        "weekends": [_weekend(weekend, _codes(weekends), files) for weekend in weekends],
    }


def _codes(weekends: list[RaceWeekend]) -> dict[str, str]:
    """Three-letter code by the official record's driver name. The record lacks some codes.

    A driver who did not start is missing from that weekend's entries, but not from every weekend's.
    """
    codes = {}
    for weekend in weekends:
        code_of = {entry.number: entry.driver for entry in weekend.entries}
        for driver, number in weekend.official.driver_numbers.items():
            if number in code_of:
                codes[driver] = code_of[number]
    return codes


def _weekend(weekend: RaceWeekend, codes: dict[str, str], files: dict[str, dict]) -> dict:
    official = weekend.official
    team_of = {row.number: row.team for row in official.race}
    return {
        "id": weekend.id,
        "round": official.round,
        "name": weekend.event,
        "circuit": official.circuit,
        "city": official.city,
        "country": official.country,
        "sessions": [
            {
                "id": session,
                "startsAt": None if at is None else at.isoformat().replace("+00:00", "Z"),
                "files": files.get(f"{weekend.id}/{session}"),
            }
            for session, at in official.starts.items()
        ],
        "podium": _podium(official, codes),
        "drivers": [
            {
                "driver": codes[row.driver],
                "team": team_of.get(official.driver_numbers.get(row.driver)),
                "points": row.points,
                "wins": row.wins,
            }
            for row in official.drivers
        ],
        "teams": [
            {"team": row.team, "points": row.points, "wins": row.wins} for row in official.teams
        ],
    }


def _podium(official: OfficialRound, codes: dict[str, str]) -> list[str] | None:
    code_of = {number: codes[driver] for driver, number in official.driver_numbers.items()}
    first = sorted(official.race, key=lambda row: row.position)[:3]
    return [code_of[row.number] for row in first] or None
