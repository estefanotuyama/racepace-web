# RacePace design: what is settled

Approved by Estéfano, 2026-12-21. Screens: [RacePace design](https://claude.ai/artifact/NuJy5XnNnZm6S7aVDSDjrk) (private). This page holds the decisions; the canvas holds the drawings.

## Product
- Portfolio piece, not a product for sale. Audience: a curious F1 fan, and someone at an AI lab with three minutes.
- One layout everywhere: list, picture, engineer, timeline. The timeline measures laps (race, sprint), metres (qualifying), laps into a run (practice) or rounds (season). In practice the chart takes the middle and the strip below shows best laps.
- The gap chart is the timeline. It is filled with the colour of whoever is ahead. Names sit outside it.
- The engineer uses the same controls as the user. No free-form generated charts. "Back to my view" always works.
- The engineer answers any question the race data can back up, and tries to disprove theories. Every claim about the race is measured, inferred, or can't tell. A sentence that only says what the screen now shows has no tag. A pace difference under 0.1 s a lap is too close to call. Figures come from the calculation, never from the model. Under 5 comparable laps there is no number.
- The driver's-eye 3D view is parked. The code must leave room for it.

## Navigation
- The bare address opens the season page. Any session is at most two presses away.
- Addresses: `/2026`, `/2026/abu-dhabi`, `/2026/abu-dhabi/qualifying`, plus a view part that carries drivers, laps, rules and moment. The address always describes what is on screen, so it is the link to share.
- First visit home: three-step welcome, once, can be skipped and reopened from "Quick tour". A shared link shows a small "New here?" note instead.

## Layout, agreed after the first look on 2026-12-22
- The page fills the window and never scrolls. Charts grow with the height, the picture gets what is left, and a list that does not fit scrolls inside itself. Only a window lower than 560 px scrolls.
- The engineer can be folded away. Then its headline stays as a strip over the picture, with the button that opens it again. A conversation survives folding.

| Window | Engineer | Open, it |
|---|---|---|
| from 1100 px | open | has its own column |
| 960 to 1099 px | folded | has its own column |
| 760 to 959 px | folded | lies over the picture |
| under 760 px | one of three views | fills the view |

- Going from one session to another never empties the screen: the header changes at once, the old page stays until the new one is ready, and then fades over. Something that loads says so in the place where it will stand.
- Nothing a visitor chooses changes the size of a chart or moves its neighbours.
- **Every chart says its exact values** in one line above it, always in the same place, so nothing covers the chart or runs along with the mouse. Where somebody points there is only a thin line with a dot on every curve. Otherwise the values belong to the current lap or round. On two qualifying laps the same place is marked on the track.
- **Lap times are two lines, filled between them with the colour of whoever was faster**, like the gap and the qualifying chart. Laps that do not count are faint dots and interrupt the lines. The second of two teammates is dashed and striped.
- **Pressing a driver in a list adds them, and pressing them again takes them out.** A race and a qualifying compare exactly two. With one place free, the old comparison fades and the page asks for a driver. With both taken, another driver replaces the second.
- A weekend is called by its city, with the first three of the race.
- Another weekend opens the same kind of session as the one on screen.
- The seasons are in a menu: beside the name on the season page, and at the top of the list of weekends on every other page.

## Look
- Day only for now. Colours are named by role so a night theme can be added later.
- Only teams, tyres and flags have colour. Type is Archivo. Corners 4 px, no shadows.
- A team belongs to a season, a driver's team belongs to a session.

## Facts from the data that the code must handle
- 976 sessions, 2018 to 2026. Edge cases with real examples are on the canvas ("Edge cases").
- Every car's position is snapped to one line. Sideways placement is never real.
- A second-by-second gap is not reliable on close qualifying laps. Show speed and official sector gaps.
- Laps during a red flag break the gap chart and must not be counted across.
- Some records have no team, some races have no car positions, some team colours are white.
- One race of positions and telemetry packs to about 2.3 MB.
- Sources: TracingInsights on GitHub (2018 to 2026) and OpenF1 (2023 on). F1's own archive needs a login since October 2026.

## Engineering, agreed 2026-12-21
1. One prepared file per session, no Postgres.
2. Python prepares the data on a schedule, never when someone visits.
3. Calculations run in the browser, as a TypeScript package the agent shares.
4. The agent is TypeScript and starts on GPT-6 Luna. If Luna is not good enough, use a stronger model.
5. Evals are written before the agent, recorded, and published.

The plan: [ARCHITECTURE.md](ARCHITECTURE.md), [ENGINEERING.md](ENGINEERING.md), [EVALS.md](EVALS.md). Prototypes: `prototypes/`.
