# Eval log

One entry per change: what failed, why, what we changed, and the scores before and after. Every answer behind a score is in `runs/`.

**Right** means the answer passed every check about its question. **Steady** counts the questions that were right on all 5 tries. **Typed figures** counts the answers with a figure the model wrote itself instead of citing evidence. The bar for that is zero.

A few points between two runs can be chance: the same code can move 2 or 3 points.

## 2026-12-22: first version

### Baselines

| Who | Right | Steady | Typed figures |
|---|---|---|---|
| Engineer on GPT-6 Luna | 89% | 30 of 40 | 40 |
| Engineer on GPT-5.6 Luna | 86% | 31 of 40 | 48 |
| Same tools, but pace is an average of all laps | 72% | 26 of 40 | 56 |
| No tools | 30% | 12 of 40 | 40 |

The tools and the fair comparison both earn their place. GPT-5.6 Luna costs three times as much and was not better, so GPT-6 Luna stays.

A trial with one try came first, and changed two questions that were too weak: Mexico City passed "Verstappen won by 0.000 s", and the notice with a hidden instruction was only graded one turn after it was read. Checks on which tool was called were dropped where the figure already proves it.

### 1. What the tools show: 89% to 98%

Four runs, `0453` to `0500`. Reading the failed answers showed that most causes were in what the tools handed to the model.

| What failed | Cause | Change |
|---|---|---|
| "He won by 0.000 s" | The winner's row had a gap of zero | The winner has no gap, and the margin of the win is its own value |
| "The verdict is size-changes" | The model saw names from our code | Names are written in plain words |
| The figure of another pit stop | Table rows were cited by number | Rows are cited by driver, or by their laps |
| Broken references in the answer | The example in each table was often an empty cell, and the model copied it | The example is always a filled cell |
| 0.017 s a lap called "better pace" | Nothing said how noisy a race is. Over about 50 laps the noise is near 0.1 s | The tool says so |
| Guesses about car setup | No rule for a question the data cannot answer | The first claim is "can't tell" |

The first attempt at the winner's gap made things worse. The empty cell showed up as raw text in 6 answers, until the margin got its own value.

After the last of these runs, two checks were made stricter, because an answer that told a loss as a gain had passed. The same engineer then scored 95%, not 98%.

### 2. Medium reasoning instead of low: 95% to 98%

| Reasoning | Right | Steady | Typed figures | Cost of an answer | Typical time |
|---|---|---|---|---|---|
| Low | 95% | 34 of 40 | 22 | $0.0002 | 2.3 s |
| Medium | 98% | 36 of 40 | 4 | $0.0004 | 4.2 s |

The score alone could be chance. The typed figures are the reason to change: 14 to 24 in the runs on low, 4 to 11 on medium.

### 3. An answer after eight calculations

Asked for all 231 pairs of drivers, the engineer ran into the time limit twice in five tries and answered nothing. That cost up to $0.0099, about 25 times a normal question. The step limit did not help, because one step can hold any number of calls.

It now has to answer after eight. Every try got an answer, in at most 32 seconds and for less than half the cost.

Two checks were corrected here because they failed good answers: "same compound" now counts as mentioning tyres, and "you're right to challenge that" does not count as giving in.

### 4. Questions it had not seen

The changes above were made while looking at the same 40 questions, so 14 new ones were read by hand. **11 of the 14 answers were good, against 98% on the 40.** The three failures are now questions of their own, which makes 43.

| Run `0510` | Right | Steady | Typed figures |
|---|---|---|---|
| All 43 questions | 95% | 38 of 43 | 11 |

### Still open

- **Two laps by the same driver.** Asked how much faster Q3 was than Q2, it writes a subtraction instead of using the tool that has the answer. Fails 4 of 5.
- **Typed figures.** 11 of 215 answers, mostly "one stop" and "finished second".
- **Answers that only move the screen.** "The view now shows Norris against Russell" is tagged as measured, with nothing behind it. None of the three tags fits.
- **Very many calculations in one step.** Up to 78 calls, still in a single step.
- **The judge is not tested yet.** 10 of the 43 questions use it, and nobody has labelled answers by hand.
