# Benchmark report

Trials from 2026-12-23 to 2026-12-24, Claude Code 2.1.357, 2.1.358, alphaTab 1.9.0. Server build cd44cef99ab0b9fc, judged by build cd44cef99ab0b9fc.

## Scores

Passed is the primary score: valid by the full rules and on task. Warnings are per score that alphaTab reads.

| Model | Arm | Trials | Passed | Valid | Valid by alphaTab alone | Warnings |
| --- | --- | --- | --- | --- | --- | --- |
| claude-haiku-5-5 | baseline | 90 | 12% | 14% | 23% | 45.71 |
| claude-haiku-5-5 | server | 90 | 100% | 100% | 100% | 0.00 |
| claude-opus-5-6 | baseline | 90 | 89% | 89% | 89% | 4.44 |
| claude-opus-5-6 | server | 90 | 100% | 100% | 100% | 0.00 |
| claude-sonnet-5-6 | baseline | 90 | 88% | 88% | 88% | 4.08 |
| claude-sonnet-5-6 | server | 90 | 99% | 99% | 99% | 0.00 |

## Difference between the arms

Server minus baseline in percentage points, with the 95% interval of a paired bootstrap over the prompts.

| Model | Prompts | Difference | 95% interval | Verdict |
| --- | --- | --- | --- | --- |
| claude-haiku-5-5 | 30 | 87.8 | 78.9 to 95.6 | success |
| claude-opus-5-6 | 30 | 11.1 | 3.3 to 20.0 | success |
| claude-sonnet-5-6 | 30 | 11.1 | 3.3 to 18.9 | success |

## Effort per trial

| Model | Arm | Turns | Calls | Input | Cache write | Cache read | Output | USD | Seconds |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| claude-haiku-5-5 | baseline | 1.0 | none | 2 | 730 | 0 | 8,674 | 0.0045 | 39 |
| claude-haiku-5-5 | server | 5.0 | reference 1.5, render 1.0, validate 1.4 | 10 | 16,512 | 41,337 | 8,078 | 0.0078 | 35 |
| claude-opus-5-6 | baseline | 1.0 | none | 2 | 704 | 0 | 2,880 | 0.0633 | 25 |
| claude-opus-5-6 | server | 5.7 | reference 2.1, render 1.4, validate 1.3 | 7 | 18,015 | 26,977 | 4,546 | 0.2405 | 36 |
| claude-sonnet-5-6 | baseline | 1.0 | none | 2 | 708 | 0 | 3,360 | 0.0364 | 23 |
| claude-sonnet-5-6 | server | 4.8 | reference 1.6, render 1.2, validate 0.9 | 9 | 12,660 | 33,285 | 4,161 | 0.0956 | 27 |

## Errors by rule

A report lists at most 25 problems of a score, so the last column can be too low.

| Model | Arm | Rule | Scores | Errors listed |
| --- | --- | --- | --- | --- |
| claude-haiku-5-5 | baseline | AT202 | 40 | 40 |
| claude-haiku-5-5 | baseline | AT208 | 10 | 221 |
| claude-haiku-5-5 | baseline | AT218 | 7 | 142 |
| claude-haiku-5-5 | baseline | AT204 | 7 | 7 |
| claude-haiku-5-5 | baseline | AT205 | 6 | 49 |
| claude-haiku-5-5 | baseline | bar-too-short | 4 | 21 |
| claude-haiku-5-5 | baseline | bar-too-long | 4 | 13 |
| claude-haiku-5-5 | baseline | AT209 | 3 | 3 |
| claude-haiku-5-5 | baseline | alphatab-exception | 2 | 2 |
| claude-haiku-5-5 | baseline | AT206 | 2 | 2 |
| claude-haiku-5-5 | baseline | ts-conflict | 2 | 2 |
| claude-haiku-5-5 | baseline | note-swallowed | 1 | 7 |
| claude-opus-5-6 | baseline | AT218 | 8 | 186 |
| claude-opus-5-6 | baseline | AT205 | 1 | 7 |
| claude-opus-5-6 | baseline | AT219 | 1 | 1 |
| claude-sonnet-5-6 | baseline | AT205 | 5 | 75 |
| claude-sonnet-5-6 | baseline | AT218 | 4 | 76 |
| claude-sonnet-5-6 | baseline | AT212 | 2 | 4 |
| claude-sonnet-5-6 | baseline | note-swallowed | 1 | 1 |

## Trials that did not pass

| Model | Arm | Prompt | Trial | Why |
| --- | --- | --- | --- | --- |
| claude-haiku-5-5 | baseline | bass-01 | 1 | not valid: AT209, AT208 |
| claude-haiku-5-5 | baseline | bass-01 | 2 | not valid: AT204 |
| claude-haiku-5-5 | baseline | bass-01 | 3 | not valid: bar-too-short |
| claude-haiku-5-5 | baseline | bass-02 | 1 | not valid: bar-too-long |
| claude-haiku-5-5 | baseline | bass-02 | 2 | not valid: AT209, AT208 |
| claude-haiku-5-5 | baseline | bass-02 | 3 | not valid: AT208 |
| claude-haiku-5-5 | baseline | bass-03 | 1 | not valid: AT202 |
| claude-haiku-5-5 | baseline | bass-03 | 2 | not valid: AT202 |
| claude-haiku-5-5 | baseline | bass-03 | 3 | not valid: AT202 |
| claude-haiku-5-5 | baseline | drums-01 | 1 | not valid: AT202 |
| claude-haiku-5-5 | baseline | drums-01 | 3 | not valid: AT218 |
| claude-haiku-5-5 | baseline | drums-02 | 1 | not valid: AT202 |
| claude-haiku-5-5 | baseline | drums-02 | 2 | not valid: AT204 |
| claude-haiku-5-5 | baseline | drums-02 | 3 | not valid: AT204 |
| claude-haiku-5-5 | baseline | drums-03 | 3 | not valid: AT218 |
| claude-haiku-5-5 | baseline | drums-04 | 1 | not valid: bar-too-long; off task: bars |
| claude-haiku-5-5 | baseline | drums-04 | 2 | off task: bars |
| claude-haiku-5-5 | baseline | drums-04 | 3 | not valid: bar-too-short; off task: bars |
| claude-haiku-5-5 | baseline | drums-05 | 3 | not valid: AT218 |
| claude-haiku-5-5 | baseline | guitar-01 | 2 | not valid: AT205 |
| claude-haiku-5-5 | baseline | guitar-02 | 1 | not valid: AT204 |
| claude-haiku-5-5 | baseline | guitar-02 | 2 | not valid: AT204 |
| claude-haiku-5-5 | baseline | guitar-02 | 3 | not valid: AT202 |
| claude-haiku-5-5 | baseline | guitar-03 | 1 | not valid: AT202 |
| claude-haiku-5-5 | baseline | guitar-03 | 2 | not valid: AT202 |
| claude-haiku-5-5 | baseline | guitar-03 | 3 | not valid: AT202 |
| claude-haiku-5-5 | baseline | guitar-04 | 1 | not valid: AT208 |
| claude-haiku-5-5 | baseline | guitar-04 | 2 | not valid: AT205, AT202 |
| claude-haiku-5-5 | baseline | guitar-04 | 3 | not valid: AT208, note-swallowed, AT218 |
| claude-haiku-5-5 | baseline | guitar-05 | 1 | not valid: AT202 |
| claude-haiku-5-5 | baseline | guitar-05 | 2 | not valid: AT202 |
| claude-haiku-5-5 | baseline | guitar-05 | 3 | not valid: AT202 |
| claude-haiku-5-5 | baseline | guitar-06 | 1 | not valid: AT208 |
| claude-haiku-5-5 | baseline | guitar-06 | 2 | not valid: AT208 |
| claude-haiku-5-5 | baseline | guitar-06 | 3 | not valid: AT208 |
| claude-haiku-5-5 | baseline | guitar-07 | 1 | not valid: alphatab-exception |
| claude-haiku-5-5 | baseline | guitar-07 | 2 | not valid: AT206, AT202 |
| claude-haiku-5-5 | baseline | guitar-07 | 3 | not valid: bar-too-long |
| claude-haiku-5-5 | baseline | guitar-08 | 1 | not valid: AT205 |
| claude-haiku-5-5 | baseline | guitar-08 | 2 | not valid: AT202 |
| claude-haiku-5-5 | baseline | guitar-08 | 3 | not valid: AT202 |
| claude-haiku-5-5 | baseline | lyrics-01 | 3 | not valid: AT202 |
| claude-haiku-5-5 | baseline | lyrics-02 | 1 | not valid: bar-too-short |
| claude-haiku-5-5 | baseline | lyrics-02 | 2 | not valid: AT202 |
| claude-haiku-5-5 | baseline | lyrics-02 | 3 | not valid: bar-too-short |
| claude-haiku-5-5 | baseline | lyrics-03 | 1 | not valid: AT202 |
| claude-haiku-5-5 | baseline | lyrics-03 | 2 | not valid: AT202 |
| claude-haiku-5-5 | baseline | lyrics-03 | 3 | not valid: AT202 |
| claude-haiku-5-5 | baseline | pitched-01 | 1 | not valid: AT205 |
| claude-haiku-5-5 | baseline | pitched-01 | 3 | not valid: AT202 |
| claude-haiku-5-5 | baseline | pitched-02 | 1 | not valid: AT202 |
| claude-haiku-5-5 | baseline | pitched-02 | 2 | not valid: AT202 |
| claude-haiku-5-5 | baseline | pitched-02 | 3 | not valid: AT205, AT202 |
| claude-haiku-5-5 | baseline | pitched-03 | 1 | not valid: AT202 |
| claude-haiku-5-5 | baseline | pitched-03 | 2 | not valid: AT202 |
| claude-haiku-5-5 | baseline | pitched-03 | 3 | not valid: AT204 |
| claude-haiku-5-5 | baseline | pitched-04 | 1 | not valid: bar-too-long |
| claude-haiku-5-5 | baseline | pitched-04 | 2 | not valid: AT205 |
| claude-haiku-5-5 | baseline | pitched-04 | 3 | not valid: AT204 |
| claude-haiku-5-5 | baseline | pitched-05 | 1 | not valid: AT202 |
| claude-haiku-5-5 | baseline | pitched-05 | 2 | not valid: AT202 |
| claude-haiku-5-5 | baseline | pitched-05 | 3 | not valid: AT202 |
| claude-haiku-5-5 | baseline | pitched-06 | 1 | not valid: AT218, ts-conflict |
| claude-haiku-5-5 | baseline | pitched-06 | 2 | not valid: AT209, AT218 |
| claude-haiku-5-5 | baseline | pitched-06 | 3 | not valid: AT208, ts-conflict |
| claude-haiku-5-5 | baseline | several-01 | 1 | not valid: AT208 |
| claude-haiku-5-5 | baseline | several-01 | 2 | not valid: alphatab-exception |
| claude-haiku-5-5 | baseline | several-01 | 3 | off task: tracks |
| claude-haiku-5-5 | baseline | several-02 | 1 | not valid: AT202 |
| claude-haiku-5-5 | baseline | several-02 | 2 | not valid: AT202 |
| claude-haiku-5-5 | baseline | several-02 | 3 | not valid: AT202 |
| claude-haiku-5-5 | baseline | several-03 | 1 | not valid: AT206, AT202 |
| claude-haiku-5-5 | baseline | several-03 | 2 | not valid: AT202 |
| claude-haiku-5-5 | baseline | several-03 | 3 | not valid: AT202 |
| claude-haiku-5-5 | baseline | several-04 | 1 | not valid: AT202 |
| claude-haiku-5-5 | baseline | several-04 | 2 | not valid: AT202 |
| claude-haiku-5-5 | baseline | several-05 | 1 | not valid: AT202 |
| claude-haiku-5-5 | baseline | several-05 | 2 | not valid: AT218 |
| claude-haiku-5-5 | baseline | several-05 | 3 | not valid: AT202 |
| claude-opus-5-6 | baseline | drums-02 | 1 | not valid: AT218 |
| claude-opus-5-6 | baseline | drums-02 | 2 | not valid: AT218 |
| claude-opus-5-6 | baseline | drums-03 | 2 | not valid: AT218 |
| claude-opus-5-6 | baseline | drums-03 | 3 | not valid: AT218 |
| claude-opus-5-6 | baseline | drums-04 | 1 | not valid: AT218 |
| claude-opus-5-6 | baseline | drums-05 | 2 | not valid: AT219 |
| claude-opus-5-6 | baseline | drums-05 | 3 | not valid: AT218 |
| claude-opus-5-6 | baseline | pitched-05 | 1 | not valid: AT205 |
| claude-opus-5-6 | baseline | several-01 | 2 | not valid: AT218 |
| claude-opus-5-6 | baseline | several-01 | 3 | not valid: AT218 |
| claude-sonnet-5-6 | baseline | drums-02 | 1 | not valid: AT218 |
| claude-sonnet-5-6 | baseline | drums-04 | 2 | not valid: AT218 |
| claude-sonnet-5-6 | baseline | guitar-02 | 1 | not valid: AT205 |
| claude-sonnet-5-6 | baseline | guitar-04 | 2 | not valid: AT218 |
| claude-sonnet-5-6 | baseline | pitched-04 | 2 | not valid: AT205 |
| claude-sonnet-5-6 | baseline | pitched-04 | 3 | not valid: AT205 |
| claude-sonnet-5-6 | baseline | pitched-05 | 3 | not valid: AT205 |
| claude-sonnet-5-6 | baseline | several-01 | 3 | not valid: AT205 |
| claude-sonnet-5-6 | baseline | several-03 | 1 | not valid: AT212 |
| claude-sonnet-5-6 | baseline | several-03 | 3 | not valid: AT212 |
| claude-sonnet-5-6 | baseline | several-05 | 3 | not valid: note-swallowed, AT218 |
| claude-sonnet-5-6 | server | drums-01 | 3 | no score in the answer |
