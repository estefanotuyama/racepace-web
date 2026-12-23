# Calculations

What every figure on the site means, precisely enough to work it out without reading the code. `core` implements this page. `evals/answers` implements it a second time in Python, written from this page alone, and the two must agree.

Inputs are the prepared session, replay and season files (`core/session`). All times are whole milliseconds. A median of an even count is the mean of the two middle values, rounded to a whole millisecond, halves away from zero.

Questions are checked before they get here: every driver or team named is in the file, a pair is two different ones, and a range of laps is in order and inside the race. Anything else is an error, not an answer.

**Every answer names who, never a sign.** "Verstappen faster, by 250" cannot be misread. A difference of zero names nobody.

## Fair laps

A lap of a race or sprint is **clean** unless one of these is true. The first that applies is the reason it is left out:

| Order | Reason | When |
|---|---|---|
| 1 | `no-lap` | The driver has no such lap, or it was not finished |
| 2 | `start` | Lap 1 |
| 3 | `red-flag` | The lap is in a red flag period |
| 4 | `pit-lane` | `pitInMs` or `pitOutMs` is set |
| 5 | `not-green` | `track` is anything but exactly green, or unknown |
| 6 | `no-time` | There is no lap time |

A lap whose time the stewards deleted still counts: the car did drive it.

A driver's **red flag period** runs from a lap whose `track` includes red to the restart lap, both included. The restart lap is the first later lap whose `track` is known and has no red, safety car or virtual safety car. The field starts again from standing, so that lap says nothing about pace.

When two drivers are compared lap by lap, a lap is left out if it is not clean for either one. The first driver's reason is given if both have one. Then the optional rules apply, in this order:

| Rule | Leaves out | When |
|---|---|---|
| `same-tyre` | `different-tyre` | Different compounds, a compound or age unknown, or ages more than 3 laps apart |
| `clear-air` | `traffic` | Either car started the lap less than 1,000 ms after another car crossed the line |

For `clear-air`, take every known lap end of every car in the session, in time order. A car's distance to traffic at the start of lap *n* is its own end of lap *n − 1* minus the latest earlier end by a **different** car. With no earlier end it is in clear air. A tie counts as 0.

## Pace: `comparePace(session, a, b, laps, rules)`

`laps` is an inclusive range. Left out, it is lap 1 to the last lap both drivers finished. Laps in it that one of them never drove are left out as `no-lap`. If they share no finished lap in the whole race, with or without a range: can't tell, reason `no-shared-laps`.

- For each used lap: `a`'s lap time minus `b`'s. The result is the **median of those differences**.
- **Fewer than 5 used laps: can't tell**, reason `too-few-laps`.
- `faster` is the driver with the lower time, `byMs` the size, `laps` the number used.

**Does it hold?** The same range is counted in three fair ways, always without `clear-air`:

| Way | Difference |
|---|---|
| `same-laps` | Median of differences on laps clean for both |
| `all-clean-laps` | Median of `a`'s clean laps minus the median of `b`'s, each driver on their own laps, each median rounded first. Each needs 5 |
| `same-tyre` | `same-laps` with the `same-tyre` rule |

A way with fewer than 5 laps has no answer. The verdict is the first of these that applies:

| Order | Verdict | When |
|---|---|---|
| 1 | `too-close` | The result is less than 100 ms, including 0 |
| 2 | `changes` | Any answer names someone else than the result does, or nobody |
| 3 | `unknown` | `same-tyre` has no answer: they were never on comparable tyres for long enough |
| 4 | `size-changes` | Everyone agrees on who, but among the result and the answers the largest difference is more than 200 ms above the smallest, and more than 1.5 times as large |
| 5 | `holds` | Otherwise |

With `too-close` the answer still says who and by how much, because that is what was measured. It only says that it means nothing.

**Why 100 ms.** Take every pair of drivers in the 27 races and sprints of 2026 with at least 20 laps to compare, 4,207 in all, and compare them twice: on every other lap, and on the laps in between. The two halves of the same race should agree on who was faster.

| Result | Pairs | The halves name different drivers |
|---|---|---|
| under 25 ms | 84 | 85% |
| 25 to 50 ms | 86 | 55% |
| 50 to 75 ms | 82 | 40% |
| 75 to 100 ms | 63 | 32% |
| 100 to 150 ms | 121 | 19% |
| 150 to 200 ms | 125 | 14% |
| 200 to 300 ms | 242 | 4% |
| more | 3,404 | 2% or less |

## Gap: `leadMs(session, a, b, lap)`

`b`'s end of that lap minus `a`'s. Positive: `a` is ahead. Before lap 1 it is 0. Unknown if either end is unknown.

**On the chart:** `gapByLap` is the lead at the end of every lap, from 0 before the start. There is no value on a lap with a red flag, or once either has no end for a lap.

## The order after a lap: `orderAfterLap(session, lap)`

In this order:

1. The cars that completed the lap, which is every car whose official number of laps is at least this one, by their place at its end. Cars whose place is unknown come after them, in the order of the result. Each has the gap between its end of this lap and that of the car in first place. The gap is unknown when either end is, when nobody is known to be first, and when either car had a red flag on this lap.
2. The cars that finished the race with fewer laps than this, by their official place, with how many laps short they were and the tyre of their last lap.
3. All others with fewer laps are out, in the order of the result.

## When the winner took the lead: `ledToTheEndFrom(session)`

The first lap from which the winner was in first place at the end of every lap until their last. It is 1 when they were first at the end of every lap. **Can't tell** when they were not first at the end of their last lap, because then somebody lost the win after the flag, or when their place is unknown on that last lap or on the lap just before the stretch.

## Sets of tyres: `tyreSets(session, driver)`

The laps a driver did on each set, in order: first lap, last lap and compound. The sets are those of **Tyres** in Facts. A lap without a known compound belongs to the set before it, or to the first one, so a new set starts at the first lap whose compound is known. Together they cover every lap the driver has. A driver without any known compound has none.

## Typical pace: `typicalPace(session, laps, rules)`

For each driver alone: the median of their own clean laps in the range, fastest first, equal ones by code. With `clear-air`, a lap started within a second of any other car does not count. `same-tyre` changes nothing, because nobody is compared. A driver with fewer than 5 laps is left out. `behindMs` is how much slower each is than the first.

## Where a gap came from: `explainGap(session, a, b, laps)`

Splits the change in lead over a range into phases that add up exactly. Without a range: lap 1 to the last lap both finished. **Can't tell**, reason `no-shared-laps`, if they share no finished lap in the whole race, reason `lap-not-reached` if one of them did not finish the last lap of the range, and reason `no-clock`, if any lead in the range, or the one before it, is unknown.

Each lap gets the first label that applies:

| Order | Phase | When, for either driver |
|---|---|---|
| 1 | `red-flag` | The lap is in the driver's red flag period |
| 2 | `start` | Lap 1, and lap 2 if it was not fully green |
| 3 | `pit-lane` | `pitInMs` or `pitOutMs` is set. Usually a stop, but also a drive-through |
| 4 | `safety-car` | `track` includes the safety car |
| 5 | `virtual-safety-car` | `track` includes the virtual safety car |
| 6 | `racing` | Otherwise |

Neighbouring laps with the same label form one phase. Its change is the lead at its last lap minus the lead before its first. A `pit-lane` phase also says who was in the pits: one driver or both.

The answer gives who led at the end of the range and by how much, who gained over the range and by how much, and for each phase its laps, who gained, and by how much.

## Facts: `getFacts(session, drivers)`

- **Race and sprint:** place, grid, laps, outcome, official gap to the winner, gap to the winner on the road, penalty after the finish, points, tyres in order, and stops. The winner has neither gap. Also who won, over whom, and by how much: the official gap of second place, unknown when second place was lapped.
- A **stop** is a lap with `pitInMs`, not driven under a red flag, after which the driver has another lap on another set of tyres. It is the same set only when the compound is the same and the tyre age is exactly one more than before. So a drive-through is not a stop. Neither is retiring into the pits, changing tyres during a red flag, or being sent through the pit lane behind the safety car. With an age unknown, a visit to the pits counts as a stop.
- **Tyres** are the compound the driver started on, and then the compound after each change of set. Skip laps without a known compound. Between one lap and the next that has one, the set changed when the compound differs, or when both ages are known and the age did not grow by exactly the number of laps between them.
- **Qualifying:** place and the best time in Q1, Q2 and Q3. **Practice:** place and best time.

Checked against the official list of pit stops: every driver matches in Abu Dhabi 2026 and Bahrain 2018. In Mexico City 2026 the official list also counts visits during the red flag, and one on lap 59 where Hülkenberg's tyres kept their age.

## Behind the first: `behindFirst(session, driver)`

In practice, the driver's best time minus that of the first in the result. In qualifying the same with their times in Q3. Unknown when either has no such time.

## Laps behind the winner: `lapsBehindWinner(session, driver)`

The official number of laps of the winner, minus the driver's.

## The standings after a round: `standingsAfter(season, of, round)`

Drivers or teams with their points after that round, in the file's order. `gained` is how many of those came since the round before, so a sprint and its race count together. Somebody who was not listed before had 0.

## Without a penalty: `withoutPenalty(session, season, driver)`

What the result would be without the time added after the finish. **Can't tell** when the driver's penalty is unknown (`no-official-time`), when it is 0 (`no-penalty`), or when points in the race do not follow the usual table (`unusual-points`).

- Classified drivers are ordered by laps completed, most first, then by official time, with the penalty taken off for that driver only. A driver without an official time keeps their order behind those with one on the same laps.
- Points by place: race 25, 18, 15, 12, 10, 8, 6, 4, 2, 1. Sprint 8, 7, 6, 5, 4, 3, 2, 1, and in 2021 only 3, 2, 1. From 2019 to 2024 the driver with the fastest lap of a race that was not deleted gets 1 more, if they are in the first ten. The official points must match this for everyone.
- Everyone whose place or points change is listed with both.
- The championship after that round is recalculated with the changed points, for drivers and teams. A driver's team is the one in this session. Equal points keep their official order. Everyone whose championship points or place change is listed with both.

## Moments: `findMoments(session, laps, drivers)`

Everything notable in a range of laps, ordered by lap, then in the order of this table. Within one kind: passes by who passed and then who was passed, notices in the order of the file, flags as they began, the rest by driver. With drivers given, only what involves one of them, plus flags.

| Moment | When |
|---|---|
| `pass` | Two cars swap order between the end of one lap and the next, which is the lap of the pass, and neither has a pit time on that lap or a `pitInMs` on the one before, and the track is not red, safety car or virtual safety car in the later lap for either |
| `stop` | As in Facts, on the lap the car enters |
| `retired` | A driver whose outcome is `retired`, on the last lap they have. That is the unfinished one, or the last finished one after retiring into the pits. Lap 1 if they have none |
| `flag` | A yellow is left out. Safety car, virtual safety car and red, on the lap being driven when it begins: one more than the most laps any car had finished |
| `notice` | A race control notice with a lap in range that names a driver, except blue flags and texts containing DELETED. It involves everyone it names |

The swap uses `position` at the end of each lap. A pass names who passed whom. In a red flag period of either car it is a `pass-at-restart` instead, listed after the passes: the field starts again from standing, and places change as they do on lap 1.

## Two qualifying laps: `compareLaps(session, replay, first, second)`

Each lap is a driver and a lap number, and they can be the same driver's.

- Overall: the faster lap and by how much. **Can't tell**, `no-time`, if either has no time.
- Each sector: the faster lap and by how much, if both have the sector. Without a recording of the cars this still works, and there is nothing about corners.
- Each corner: the lowest stored speed of each lap between 60 m before and 60 m after the corner, both included. Only corners where the two differ by 5 km/h or more are listed. Only values stored between 5 s before the start of the lap and 5 s after its end count, because a car also passes the finish line in the pit lane. A corner can only be compared if each car has one unbroken run of those over the whole stretch. The corners that cannot are listed too, so no data never looks like no difference.

**On the chart:** `speedAround` is the speed at evenly spaced places around a lap, between the two nearest of those stored values. It only draws the line: the figures come from `compareLaps`.

## The parts of qualifying: `orderInPart(session, part)`, `partReached(session, driver)`

- **Order:** the drivers with an official time in that part, fastest first.
- **Reached:** the last part the driver took part in. Q3 has ten places. Q2 has 15 until 2025, with 20 cars in the season, and 16 since 2026, with 22. The places in a part go first to whoever has a lap in it or in a later part, and the ones left over to the best placed of the others. So a driver who went on but did not drive is not shown as out too early, and one who lost every time afterwards does not push somebody else into the wrong part.

## Long runs in practice: `longRuns(session, drivers)`

For each driver and stint: laps with a time, without a pit time, and on a fully green track, no slower than 103.5% of the fastest of them in the whole stint. A deleted time counts. **Every stretch of 6 or more such laps in a row is a long run**, so one lap that does not count, or is missing, ends it, and a stint can have two. Its figures are the tyre of its first lap, that lap, the number of laps and their median time. Runs are listed fastest first, equal ones by code and then by first lap.

The laps have to be in a row because a driver who tries for one fast lap after another, with slow laps in between, has six good laps too, and says nothing about race pace.

Fuel is unknown, and it can be worth more than the differences. Every answer from practice says so.

## The season: `seasonStory(season, kind, names)`

`kind` is drivers or teams. For the named pair: points after each round, who led between them, and each round where the lead between them changed hands: the other one is ahead than whoever was ahead last. A tie changes nothing.

**When the title was settled:** the first round after which the margin of the championship leader, whoever the pair is, over second is more than anyone could still score. What is left is 25 for each race to come and 8 for each sprint, or 43 and 15 for a team. From 2019 to 2024 a race is worth 1 more, for the fastest lap. In 2021 a sprint was worth 3, or 5 for a team. A margin exactly equal is not settled. The answer gives the round and the name of its weekend.
