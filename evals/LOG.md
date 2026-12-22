# Eval log

One entry per change: what failed, why, what we changed, and the scores before and after. Every answer behind a score is in `runs/`.

- **Right:** the answer passed every check about its question.
- **Steady:** questions that were right on all 5 tries.
- **Typed figures:** answers with a figure the model wrote itself instead of citing evidence. The bar is zero.
- **Wrong counts:** answers with a small count or place in words that the evidence does not back up. The bar is zero.

A few points between two runs can be chance: the same code can move 2 or 3 points.

## The checks changed on 2026-12-22

An independent review found answers that passed and should not have, and the promise about figures changed. So every run was graded again with the checks of today, without asking the model again. All scores below are the new ones. The grades inside the older files in `runs/` are the ones given at the time.

| Run | What it was | Right then | Right | Steady | Typed figures then | Typed figures | Wrong counts |
|---|---|---|---|---|---|---|---|
| `0446` | Engineer on GPT-6 Luna, baseline | 89% | 89% | 30 of 40 | 40 | 5 | 1 |
| `0447` | No tools | 30% | 33% | 13 of 40 | 40 | 16 | 28 |
| `0448` | Same tools, but pace is an average of all laps | 72% | 71% | 27 of 40 | 56 | 10 | 0 |
| `0451` | Engineer on GPT-5.6 Luna | 86% | 87% | 31 of 40 | 48 | 11 | 1 |
| `0453` | Clearer tools and prompt | 93% | 95% | 35 of 40 | 48 | 8 | 0 |
| `0456` | Rows cited by driver | 96% | 96% | 35 of 40 | 14 | 2 | 0 |
| `0458` | Phases cited by laps | 98% | 98% | 37 of 40 | 24 | 3 | 1 |
| `0500` | Same, second time | 95% | 95% | 34 of 40 | 22 | 5 | 0 |
| `0503` | Medium reasoning | 98% | 99% | 38 of 40 | 4 | 0 | 0 |
| `0506` | An answer after eight calculations | 98% | 98% | 37 of 40 | 10 | 1 | 0 |
| `0510` | Three harder questions added | 95% | 95% | 38 of 43 | 11 | 2 | 0 |
| `0523` | After the review | 95% | 95% | 39 of 43 | 6 | 3 | 0 |

**The promise about figures.** Before, no figure could be typed at all, and "one stop" counted as a failure as much as "0.257 s". Now times, gaps, speeds and points must still never be typed. Small counts and places may be written in words, and then they have to be right for the driver they are about. The lower numbers of typed figures come from this change. **They are not an improvement.**

**What the review found in the checks:**

- Five questions passed an answer that named the wrong driver as the faster one, as long as the figure was right. No recorded answer had done that.
- A figure from the wrong row passed when the question did not ask for that figure: "Verstappen passed Piastri on lap 55" (it was lap 57), and a winning margin that belonged to two other drivers.
- Some good answers failed: "the opening sector", "same compound", "you're right to challenge that", and correcting a false premise without giving the exact margin.
- `--budget 0,30` switched the spending limit off, and calls that broke off were not counted.

## First version, 2026-12-22

A trial with one try (`0443`, before the first commit) showed two questions that were too weak, and they were changed before the baselines.

**The tools and the fair comparison both earn their place:** 89%, against 71% with plain averages and 33% with no tools. GPT-5.6 Luna costs three times as much and was not better, so GPT-6 Luna stays.

### 1. What the tools show: 89% to between 95% and 98%

Runs `0453` to `0500`. Reading the failed answers showed that most causes were in what the tools handed to the model.

| What failed | Cause | Change |
|---|---|---|
| "He won by 0.000 s" | The winner's row had a gap of zero | The winner has no gap, and the margin of the win is its own value |
| "The verdict is size-changes" | The model saw names from our code | Names are written in plain words |
| The figure of another pit stop | Table rows were cited by number | Rows are cited by driver, or by their laps |
| Broken references in the answer | The example in each table was often an empty cell, and the model copied it | The example is always a filled cell |
| 0.017 s a lap called "better pace" | Nothing said how noisy a race is. Over about 50 laps the noise is near 0.1 s | The tool says so |
| Guesses about car setup | No rule for a question the data cannot answer | The first claim is "can't tell" |

The first attempt at the winner's gap made things worse. The empty cell showed up as raw text in 6 answers, until the margin got its own value.

### 2. Medium reasoning instead of low

| Reasoning | Right | Steady | Typed figures | Cost of an answer | Typical time |
|---|---|---|---|---|---|
| Low (`0500`) | 95% | 34 of 40 | 5 | $0.0002 | 2.3 s |
| Medium (`0503`) | 99% | 38 of 40 | 0 | $0.0004 | 4.2 s |

One run each, so part of this can be chance. Medium stays because the runs after it kept the better score at a cost that hardly matters.

### 3. An answer after eight calculations

Asked for all 231 pairs of drivers, the engineer ran into the time limit twice in five tries and answered nothing. That cost at least $0.0099, about 25 times a normal question. The step limit did not help, because one step can hold any number of calls.

It now has to answer after eight. Since then every try got an answer, in at most 48 seconds.

### 4. Questions it had not seen

The changes above were made while looking at the same 40 questions, so 14 new ones were asked once and read by hand (`0508`). **11 of the 14 answers were good, against 98% on the 40.** The three failures became questions of their own, which makes 43.

### 5. After the review

| What was wrong | Change |
|---|---|
| In a follow-up question, `e1` could mean another calculation than before, so an old figure turned into a new one | Evidence keeps its name for the whole conversation |
| Passes and stops were still cited by row number | No table is cited by number any more |
| The winning margin did not say whose it was | It comes with the two drivers |
| The description of a tool explained how to answer two of the questions | Removed. The table says who was in the pits instead |

## Still open

- **Two laps by the same driver.** Asked how much faster Q3 was than Q2, it writes a subtraction instead of using the tool that has the answer. Fails 5 of 5.
- **Typed figures.** 3 of 215 answers: "38 laps", "five-second penalty" and the 231 pairs from the question.
- **Answers that only move the screen.** "The view now shows Norris against Russell" is tagged as measured, with nothing behind it. None of the three tags fits.
- **Very many calculations in one step.** Up to 78 calls, still in a single step.
- **The judge is not tested.** 9 of the 43 questions use it, and nobody has labelled answers by hand.
