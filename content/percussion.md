# Drums: how to set up a percussion staff, how drum notes are written, the drum numbers and names alphaTab accepts, patterns

## Setup

```alphatex
\track ("Drums") { instrument percussion }
\clef (neutral)
:4 36 38 36 38 |
```

- `instrument percussion` in the braces of `\track` makes its staff a percussion staff.
- `\clef (neutral)` at the start of the first bar gives it the percussion clef. Without it alphaTab draws a treble clef.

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
| 35, 36 | kick |
| 38 | snare |
| 37 | side stick |
| 91 | rim shot |
| 42 | hi-hat, closed |
| 46 | hi-hat, open |
| 92 | hi-hat, half open |
| 44 | hi-hat, pedal |
| 49 | crash, high |
| 57 | crash, medium |
| 51 | ride |
| 53 | ride bell |
| 52 | china |
| 55 | splash |
| 48, 47, 45, 43 | toms: high, mid, low, very low |
| 50, 41 | floor toms: high, low |
| 56 | cowbell |
| 54 | tambourine |
| 39 | hand clap |

## Drum names

With `\articulation (defaults)` before the first note, a drum can also be written by name. A name ignores letter case and takes a dot and duration: `KickHit.4`. Names and numbers mix: `(KickHit 42).8`.

```alphatex
\track ("Drums") { instrument percussion }
\clef (neutral)
\articulation (defaults)
:8 (KickHit HiHatClosed) HiHatClosed (SnareHit HiHatClosed) HiHatClosed (KickHit HiHatClosed) HiHatClosed (SnareHit HiHatClosed) HiHatOpen |
KickHit.4 SnareHit.4 (KickHit CrashHighHit).2 |
```

Without `\articulation (defaults)` a name is an error on a staff with `instrument percussion`.

Every number with its names. These are read from alphaTab's parser, and each one is accepted:

{{drum-names}}

Use only these names. The table in alphaTab's own entry `\articulation` has names and numbers that the parser does not accept, and `SnareHit3` and `TinkleBellHat` make alphaTab fail.

## Patterns

A rock beat in eighths with a fill of sixteenths, then a crash:

```alphatex
\title ("Rock beat with a fill")
\tempo (110)
\track ("Drums") { instrument percussion }
\clef (neutral)
\ro :8 (36 42) 42 (38 42) 42 (36 42) (36 42) (38 42) 46 |
\rc (2) :8 (36 42) 42 (38 42) 42 :16 38 38 48 48 47 47 45 45 |
:4 (36 49) r :2 r |
```

Sixteenths on the hi-hat with ghost notes on the snare, and a shuffle in triplets:

```alphatex
\tempo (90)
\track ("Drums") { instrument percussion }
\clef (neutral)
:16 (36 42) 42 42 38{g} (38 42) 42 42 38{g} (36 42) 42 (36 42) 38{g} (38 42) 42 42 46 |
:8{tu 3} (36 51) r 51 (38 51) r 51 (36 51) r 51 (38 51) r 51 |
```

A bar of 6/8 and a full-bar rest:

```alphatex
\track ("Drums") { instrument percussion }
\clef (neutral)
\ts (6 8) :8 (36 42) 42 42 (38 42) 42 42 | r.1 |
```
