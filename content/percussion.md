# Drums: how drum notes are written, drum numbers, rolls (double stroke, buzz), flams, drags and other rudiments, sticking, hands and feet in two voices, swing, odd meters, practice sheets, patterns, drum names

## Setup

```alphatex
\track ("Drums") { instrument percussion }
\clef (neutral)
:4 36 38 36 38 |
```

- `instrument percussion` in the braces of `\track` makes its staff a percussion staff.
- `\clef (neutral)` at the start of the first bar gives it the percussion clef. Without it alphaTab draws a treble clef.
- alphaTab prints an *f* under the first note even when the score names no dynamics. `\hideDynamics` among the score tags takes it away. It hides every dynamic mark, so leave it out of a score that has some.

## Drum notes

A drum is written as its number.

- A drum number takes no dot and duration: `36.4` is fret 36 on string 4, and an error on a percussion staff. Set the duration before the beats with `:4`, `:8` or `:16`, or write a chord of one drum: `(36).4`.
- Drums that are hit together are a chord: `(36 42)`. A chord takes a duration as everywhere: `(36 42).8`.
- `r` is a rest. `r.1` alone fills a bar.
- Effects stand in braces right after the number: `38{g}` ghost note, `38{ac}` accent, `36{d}` dotted. `42*8` is the same beat eight times. `:16{tu 6}` starts sextuplets, as the topic durations describes.
- Only these numbers are drums: 29 to 31, 33 to 87, 91 to 120 and 122 to 127. Any other number makes alphaTab fail on the whole score, and alphatex_validate then reports alphatab-exception.

The usual drum kit:

| Number | Drum |
|---|---|
| 36 | kick |
| 35 | second kick, drawn lower than 36 |
| 38 | snare |
| 37 | side stick, also called cross-stick |
| 91 | rim shot |
| 42 | hi-hat, closed |
| 46 | hi-hat, open |
| 92 | hi-hat, half open |
| 44 | hi-hat, pedal |
| 49 | crash, high |
| 57 | crash, medium |
| 97, 98 | the same two crashes, choked |
| 51 | ride |
| 53 | ride bell |
| 52 | china |
| 55 | splash |
| 50, 48, 47, 45, 43 | toms, from the highest to the lowest |
| 41 | low floor tom, drawn in the same place as 45 |
| 56 | cowbell |
| 54 | tambourine |
| 39 | hand clap |

- A kit with two toms and a floor tom is 50, 48 and 41. A fill down five toms is `50 48 47 45 43`. 45 and 41 look the same on the staff, so use only one of them in a score.
- Keep to one kick: 36 is drawn where a bass drum belongs, 35 one step below it.
- Congas, bongos, claves, shakers and most other hand percussion are drawn far above or below the staff on many ledger lines, and no tag moves them. Of the congas 110 (slap), 63 and 64 (open) are nearest to it. 62 (mute) already has parentheses, so leave out `{g}`. When the part has to be easy to read, write it with drums of the staff, such as 48, 45 and 37, and say in `\subtitle` which stands for what. It then sounds like those drums.

## Rolls

A roll is one note with slashes through its stem, not a row of short notes. `tp` writes the slashes: `38{tp 1}` has one, `38{tp 2}` two, `38{tp 3}` three.

This holds for practice sheets and lists of roll patterns as well: drummers read the slashes, and the sticking RR and LL under them names every stroke. Write the strokes out as single notes only when the user asks for that.

- **Double stroke roll:** each hand motion is one note with one slash, and the slash makes it two strokes, RR or LL. The roll ends with a single stroke without a slash, mostly accented. Eighths with a slash are played as sixteenths, sixteenths with a slash as thirty-seconds.
- **Buzz roll** (press roll, closed roll): `38{tp (3 buzzRoll)}` draws a z on the stem. With 0 instead of 3 it is drawn the same but makes no sound.
- **Long roll:** a half or whole note with three slashes, `:2 38{tp 3}`. Tie it to go on over a bar line, with the slashes on both notes: `38{t tp 3}`.

How many notes a numbered roll has:

| Roll | Notes |
|---|---|
| 5, 9, 13, 17 stroke | 2, 4, 6, 8 with a slash, then one accent. It ends on the hand that began |
| 7, 11, 15 stroke | 3, 5, 7 with a slash, then one accent. It ends on the other hand |
| 6 stroke | accent, 2 with a slash, accent: R LL RR L |
| 10 stroke | 4 with a slash, then two accents: RR LL RR LL R L |

All of them as a practice sheet:

```alphatex
\title ("Double stroke rolls")
\hideDynamics
\track ("Snare") { instrument percussion }
\staffDisplay (score) { clefVisibility false tsVisibility false barNumber hide }
\clef (neutral)
\ts (2 4) \section ("5 stroke") \barLineRight (none) :8 38{tp 1 lyrics "RR"} 38{tp 1 lyrics "LL"} :4 38{ac}{lyrics "R"} |
\section ("6 stroke") \barLineRight (none) :8 38{ac}{lyrics "R"} :16 38{tp 1 lyrics "LL"} 38{tp 1 lyrics "RR"} :4 38{ac}{lyrics "L"} |
\section ("7 stroke") \barLineRight (none) :8 38{tp 1 lyrics "RR"} 38{tp 1 lyrics "LL"} 38{tp 1 lyrics "RR"} 38{ac}{lyrics "L"} |
\section ("9 stroke") \barLineRight (none) :16 38{tp 1 lyrics "RR"} 38{tp 1 lyrics "LL"} 38{tp 1 lyrics "RR"} 38{tp 1 lyrics "LL"} :4 38{ac}{lyrics "R"} |
\section ("10 stroke") \barLineRight (none) :16 38{tp 1 lyrics "RR"} 38{tp 1 lyrics "LL"} 38{tp 1 lyrics "RR"} 38{tp 1 lyrics "LL"} :8 38{ac}{lyrics "R"} 38{ac}{lyrics "L"} |
\section ("11 stroke") \barLineRight (none) :16 38{tp 1 lyrics "RR"} 38{tp 1 lyrics "LL"} 38{tp 1 lyrics "RR"} 38{tp 1 lyrics "LL"} 38{tp 1 lyrics "RR"} :8 38{ac}{d lyrics "L"} |
\section ("13 stroke") \barLineRight (none) :16 38{tp 1 lyrics "RR"} 38{tp 1 lyrics "LL"} 38{tp 1 lyrics "RR"} 38{tp 1 lyrics "LL"} 38{tp 1 lyrics "RR"} 38{tp 1 lyrics "LL"} :8 38{ac}{lyrics "R"} |
\section ("15 stroke") \barLineRight (none) :16 38{tp 1 lyrics "RR"} 38{tp 1 lyrics "LL"} 38{tp 1 lyrics "RR"} 38{tp 1 lyrics "LL"} 38{tp 1 lyrics "RR"} 38{tp 1 lyrics "LL"} 38{tp 1 lyrics "RR"} 38{ac}{lyrics "L"} |
\ts (3 4) \section ("17 stroke") \barLineRight (none) :16 38{tp 1 lyrics "RR"} 38{tp 1 lyrics "LL"} 38{tp 1 lyrics "RR"} 38{tp 1 lyrics "LL"} 38{tp 1 lyrics "RR"} 38{tp 1 lyrics "LL"} 38{tp 1 lyrics "RR"} 38{tp 1 lyrics "LL"} :4 38{ac}{lyrics "R"} |
```

## Flams, drags and ruffs

Grace notes, `{gr}`, stand before the main note and take no time in the bar: do not count them.

- Flam: one grace note, `:4 38{gr} 38`. Drag: two, `38{gr} 38{gr} 38`. Ruff of four strokes: three.
- The main note may be a chord: `38{gr} (36 38 49)`.
- Before a triplet, write the grace note ahead of the `{tu 3}`: `:8 38{gr} :8{tu 3} 38 38 38`. A grace note inside the tuplet breaks its bracket.

The common rudiments with their sticking. A small letter is a grace note:

```alphatex
\title ("Flams, drags and a paradiddle")
\hideDynamics
\track ("Snare") { instrument percussion }
\clef (neutral)
\ts (2 4) \section ("Flam") :4 38{gr lyrics "l"} 38{lyrics "R"} 38{gr lyrics "r"} 38{lyrics "L"} |
\section ("Flam accent") :8 38{gr lyrics "l"} :8{tu 3} 38{ac lyrics "R"} 38{lyrics "L"} 38{lyrics "R"} :8 38{gr lyrics "r"} :8{tu 3} 38{ac lyrics "L"} 38{lyrics "R"} 38{lyrics "L"} |
\section ("Flam tap") :8 38{gr lyrics "l"} 38{ac lyrics "R"} 38{lyrics "R"} 38{gr lyrics "r"} 38{ac lyrics "L"} 38{lyrics "L"} |
\section ("Flamacue") :16 38{gr lyrics "l"} 38{lyrics "R"} 38{ac lyrics "L"} 38{lyrics "R"} 38{lyrics "L"} 38{gr lyrics "l"} :4 38{lyrics "R"} |
\section ("Drag") :4 38{gr lyrics "l"} 38{gr lyrics "l"} 38{lyrics "R"} 38{gr lyrics "r"} 38{gr lyrics "r"} 38{lyrics "L"} |
\section ("Single drag tap") :8 38{gr lyrics "l"} 38{gr lyrics "l"} 38{lyrics "R"} 38{ac lyrics "L"} 38{gr lyrics "r"} 38{gr lyrics "r"} 38{lyrics "L"} 38{ac lyrics "R"} |
\section ("Single ratamacue") :16 38{gr lyrics "l"} 38{gr lyrics "l"} :16{tu 3} 38{lyrics "R"} 38{lyrics "L"} 38{lyrics "R"} :8 38{ac lyrics "L"} :16 38{gr lyrics "r"} 38{gr lyrics "r"} :16{tu 3} 38{lyrics "L"} 38{lyrics "R"} 38{lyrics "L"} :8 38{ac lyrics "R"} |
\section ("Single paradiddle") :16 38{ac lyrics "R"} 38{lyrics "L"} 38{lyrics "R"} 38{lyrics "R"} 38{ac lyrics "L"} 38{lyrics "R"} 38{lyrics "L"} 38{lyrics "L"} |
```

## Sticking, counting, dynamics

- Sticking goes under the notes with `{lyrics "R"}` on each beat. Text with `{txt "R"}` stands above the staff, where it meets section names and accents. Counting works the same way: `:16 38{lyrics "1"} 38{lyrics "e"} 38{lyrics "+"} 38{lyrics "a"}`.
- The tag `\lyrics ("R L R R L R L L")` deals out one word per beat. A grace note takes a word too, a rest none.
- A crescendo is `{cre}` on every beat it covers, a decrescendo `{dec}`. On one beat alone it is a tiny hairpin. Write the dynamics at both ends: `38{dy p cre} 38{cre} 38{cre} 38{dy f}`.
- `{hac}` is a stronger accent than `{ac}`. In a chord the ghost note and the accent stand at their drum: `(38{g} 42)`.

## Rhythms that read well

- A drum does not ring on, so write a note up to the next one instead of a short note and rests: `:4 36 38`, not `:8 36 r 38 r`. Within a beat `:8 38{d} :16 38`, not `:16 38 r r 38`. Do not fill a grid of sixteenths with rests: hi-hat eighths stay eighths, and only the beat with a stroke in between is split, `:8 42 42 :16 42 38 :8 42`.
- Let every beat be seen: in 4/4 no note that starts off the beat runs over the middle of the bar. Split it there with a rest.
- Combine rests: `:4 r`, not `:8 r r`.

## Swing and shuffle

Write even eighths and put `\tf (triplet8th)` at the start of the bar. alphaTab prints the swing sign and plays the eighths long and short. It holds until `\tf (none)`. `\tf (triplet16th)` swings sixteenths.

Write triplets only where the middle note is played, as in a half-time shuffle with ghost notes. When it is silent, write `:4{tu 3} 51 :8{tu 3} 51` and not a rest in the middle.

## Hands and feet: one voice or two

- One voice is enough while the kick falls together with the hands or fills their gaps: `:8 (36 42) 42 (38 42) 42`.
- Write two voices when the feet have a rhythm of their own, such as the hi-hat pedal on 2 and 4, a samba or a bossa nova. The first `\voice` holds the hands with stems up, the second `\voice` the feet, 36 and 44, with stems down. A 44 among the hands in one voice turns the beams over from beat to beat.
- Give rests of the feet a place below the hands: `r{restDisplayPitch D4}`. Without it alphaTab can draw them above the staff.
- alphaTab draws the second voice in grey. That is its style and no mistake.

Swing with ride and snare in the hands, kick and hi-hat pedal in the feet:

```alphatex
\tempo (140)
\hideDynamics
\track ("Drums") { instrument percussion }
\clef (neutral)
\voice
\tf (triplet8th) :4 51 :8 51 51 :4 51 :8 51 51 | :4 51 :8 51 (38{g} 51) :4 51 :8 51 51 |
\voice
:4 r{restDisplayPitch D4} 44 r{restDisplayPitch D4} 44 | :4 36 44 r{restDisplayPitch D4} :8 44 36 |
```

## Odd meters

`\beaming (8 2 2 3)` after `\ts (7 8)` groups the eighths 2+2+3. alphaTab's own grouping is 4+3. The grouping stays in force after a change of the time signature too and then beams the new bars wrongly, so write a new one with the new signature:

```alphatex
\track ("Drums") { instrument percussion }
\clef (neutral)
\ts (7 8) \beaming (8 2 2 3) :8 (36 42) 42 (38 42) 42 (36 42) 42 42 |
\ts (4 4) \beaming (8 2 2 2 2) :8 (36 42) 42 (38 42) 42 (36 42) 42 (38 42) 42 |
```

## Repeated bars and practice sheets

- A bar that repeats the one before it is `\simile (simple) |`, with no notes in it. alphaTab draws the repeat sign and plays the bar again. For a passage use `\ro` and `\rc (2)`.
- Patterns without bar lines, clef and time signature, as in the sheet of rolls above: `\staffDisplay (score) { clefVisibility false tsVisibility false barNumber hide }` before the first bar and `\barLineRight (none)` in every bar. The pattern is still a bar, so give it a `\ts` that it fills, which is not shown. The five lines of the staff stay.

## Patterns

A rock beat in eighths with a fill of sixteenths down the toms, then a crash:

```alphatex
\tempo (110)
\track ("Drums") { instrument percussion }
\clef (neutral)
\ro :8 (36 42) 42 (38 42) 42 (36 42) (36 42) (38 42) 46 |
\rc (2) :8 (36 42) 42 (38 42) 42 :16 50 50 48 48 47 47 41 41 |
:4 (36 49) r :2 r |
```

Sixteenths on the hi-hat with ghost notes on the snare, and a half-time shuffle in triplets:

```alphatex
\tempo (90)
\track ("Drums") { instrument percussion }
\clef (neutral)
:16 (36 42) 42 42 38{g} (38 42) 42 42 38{g} (36 42) 42 (36 42) 38{g} (38 42) 42 42 46 |
:8{tu 3} (36 42) 38{g} 42 42 38{g} (36 42) (38{ac} 42) 38{g} 42 42 38{g} (36 42) |
```

## Drum names

With `\articulation (defaults)` before the first note, a drum can also be written by name. A name ignores letter case and takes a dot and duration: `SnareHit.4`. Names and numbers mix: `(KickHit2 42).8`.

```alphatex
\track ("Drums") { instrument percussion }
\clef (neutral)
\articulation (defaults)
:8 (KickHit2 HiHatClosed) HiHatClosed (SnareHit HiHatClosed) HiHatClosed (KickHit2 HiHatClosed) HiHatClosed (SnareHit HiHatClosed) HiHatOpen |
KickHit2.4 SnareHit.4 (KickHit2 CrashHighHit).2 |
```

Without `\articulation (defaults)` a name is an error on a staff with `instrument percussion`.

Every number with its names. These are read from alphaTab's parser, and each one is accepted:

{{drum-names}}

Use only these names. The table in alphaTab's own entry `\articulation` has names and numbers that the parser does not accept, and `SnareHit3` and `TinkleBellHat` make alphaTab fail.

Two names mislead: `KickHit` is 35, the lower kick, and `KickHit2` is 36. `HighFloorTomHit` is 50, the highest tom and no floor tom.
