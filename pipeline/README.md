# Pipeline

Prepares sessions as files for the site. It fetches, packs, checks against the official result, and publishes only when every check passes.

```bash
uv run --project pipeline python -m pipeline 2026 abu-dhabi/race mexico-city/race
```

Run it from the root of the repository. Files land in `pipeline/out/`. Downloads are kept in `pipeline/.cache/`: delete that folder to fetch again, because results can change months after a race.

| Source | What we take | Licence |
|---|---|---|
| [TracingInsights](https://github.com/TracingInsights) | Laps, race control, car positions | Apache 2.0 |
| [Jolpica](https://github.com/jolpica/jolpica-f1) | Calendar, official results, points | CC BY-NC-SA 4.0 |
| [OpenF1](https://openf1.org) | Official practice and sprint qualifying results, and what the others lack, from 2023 | CC BY-NC-SA 4.0 |

## When a source is wrong

A check never gives way. What the source got wrong is left out, and the report says so.

| What the source does | What happens |
|---|---|
| Moves a car back by more than 10 m in a quarter of a second, mostly at the pit entry | A new run starts there, so the car is hidden for a moment instead of driving backwards |
| Has a car more than 60 m from the finish line when a lap begins or ends | That lap has no positions |
| Puts a car more than 150 m from the track | No position |
| Puts a car in its garage from the pit entry on, as in 2019 | It is hidden in the pits, and the lap counts as seen |
| Loses a car's speed, and the distance with it | The car is found by the distance between its positions |
| Does any of this in more than 15% of the laps | The session is published without a replay |
| Lists somebody who was disqualified after the flag with 0 laps | The laps come from the timing source |
| Gives a car in practice without a time the time of the leader | No time |
| Has somebody in a race behind a car that took longer | A second official source decides, if it disagrees about nothing else and nobody with points changes place |
| Mixes up the drivers of a session, as in the first practice in Hungary 2023 | The session is refused |
| Has two cars in the same place in qualifying | A second official source decides |
| Keeps somebody disqualified from qualifying in their old place, or before 2023 only leaves out their times | They are named in the code, last and without times |
| Repeats a time of Q3 as the time of Q2 | The second official source decides |
| Does not say which part of qualifying a lap belongs to | It is the last part that had begun when the lap ended |
| Has a disqualified car in the result with a place and a time | It counts as disqualified |
| Never says that a penalty was served, as until 2024 | It was, if the next stop took that much longer than a quick one |
| Keeps a qualifying time that the stewards took away, or of a lap that ended after a red flag | The lap counts as deleted, if two official sources agree on the times that are left, or one has no times and the other no place. A few laps are named in the code |
| Has sectors that do not add up to the lap | That lap has no sectors. In more than 15% of the laps, the session is refused |
| Writes 0 for a moment it missed | It is unknown |
| Ends the lap of a car that stopped with the last sector of the lap before | That lap has no time, if there is no speed at the line either |
| Writes a lap of more than an hour without its hours | They come from the feed's clock |
| Is late or early by the same on every lap of a car, as for eight cars in Mexico 2019 | The car is named in the code, after its lap times were compared with the official lap history |
| Ends a lap up to half a second after the next one began, or misses a car at the line and gives one lap the time of two | A lap ends where the next one begins |
| Misses a car at the line, and its best lap with it, as Leclerc's in Monza 2021 | It is named in the code. The official time stays, without a lap |
| Has a race or qualifying time mistyped or missing, before 2023 | It is named in the code, with the time of formula1.com |
| Takes points from a team without saying so, as from Racing Point in 2020, or goes on counting points that were void, as Force India's in 2018 | It is named in the code |
| Starts a lap after it ended | The lap time says when it began |
| Moves a car in a way no car can, after all of the above | The session is published without a replay |
| Gives a qualifying time to a lap that began or ended in the pit lane | It does not count as a best lap, as in the official result |

A session is refused when its laps, clock or result contradict the official record.

`formats/` is generated from `core/session` by `npm run formats`. Do not edit it.

```bash
uv run --project pipeline pytest pipeline
```
