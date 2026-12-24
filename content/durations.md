# Duration values, dots, tuplets, multipliers, ties, grace notes, and how a voice fills its bar

## Values

`1` whole, `2` half, `4` quarter, `8` eighth, `16` sixteenth, `32`, `64`, `128`, `256`. Longer than a whole note: `-2` lasts two whole notes, `-4` four. Every other number is an error.

## Where a duration is written

- After the note, with a dot: `3.3.4`, `C4.8`, `r.2`, `x.3.16`. After a chord, once: `(0.1 1.2).2`.
- As a range: `:8` sets the duration of all beats after it, until the next `:` or the next beat with a duration of its own.
- A beat without a duration takes that of the beat before it. A score starts with quarters.
- The duration carries on over bar lines, and also into the next voice, staff and track. Give the first beat after `\voice`, `\staff` and `\track` its own duration.
- A drum number takes no dot and duration: `36.4` is fret 36 on string 4. Use `:4 36`, or a chord of one: `(36).4`. A drum name takes one: `SnareHit.4`.

## Dots

`{d}` after the duration makes the beat half as long again: `3.3.4{d}` lasts 3/8. `{dd}` adds three quarters: `3.3.4{dd}` lasts 7/16.

```alphatex
3.3.4{d} 5.3.8 7.3.4{dd} 5.3.16 | 3.3.2{d} r.4 |
```

## Tuplets

`{tu 3}` makes a beat one of three that take the time of two. Write it on every beat of the group, or once on a range.

| Written | Beats | In the time of |
|---|---|---|
| `{tu 3}` | 3 | 2 |
| `{tu 5}` | 5 | 4 |
| `{tu 6}` | 6 | 4 |
| `{tu 7}` | 7 | 4 |
| `{tu 9}` | 9 | 8 |
| `{tu 10}` | 10 | 8 |
| `{tu 11}` | 11 | 8 |
| `{tu 12}` | 12 | 8 |

- Any other single number is an error. Two numbers in parentheses give any other ratio: `{tu (5 2)}` is five in the time of two.
- Three eighth triplets last one quarter, three quarter triplets one half, six sixteenth sextuplets one quarter.
- On a range: `:8{tu 3}` makes every beat after it a triplet eighth, until the next `:`. A duration of its own does not end it: after `:8{tu 3}`, `3.3.4` is a triplet quarter. Write `:8` or `:4` to go back to plain beats.

```alphatex
3.3.8{tu 3} 5.3.8{tu 3} 7.3.8{tu 3} 3.3.4 :8{tu 3} 3.3 5.3 7.3 5.3 7.3 8.3 |
:16{tu 6} 3.3 5.3 7.3 5.3 7.3 8.3 :4 3.3 5.3 7.3 |
```

## Multipliers

`*4` after the duration writes the same beat four times: `3.3.8*4` is four eighths, `r.4*2` two quarter rests. Effects stand before it: `3.3.8{d}*2`.

```alphatex
3.3.8*4 (0.1 1.2).4*2 | 3.3{pm}.16*8 r.4*2 |
```

## Ties

A tied note sounds on from the note before it and adds its own duration. The note before can be in the bar before.

- Fretted: `-` in place of the fret, with the string: `3.3.2 -.3.2`.
- Pitched: `{t}` on the repeated note: `C4.2 C4{t}.2`. Do not write `-.2` for a pitched note: that is a tie on string 2.

```alphatex
\track ("Guitar") { instrument acousticguitarsteel }
3.3.2 -.3.4 5.3.4 | 5.3.1 | -.3.1 |
\track ("Flute") { instrument flute }
C5.2 C5{t}.4 D5.4 | E5.1 | E5{t}.1 |
```

## Grace notes

`{gr}` after the duration makes a beat a grace beat before the next beat. It takes no time in the bar. `{gr ob}` puts it on the beat. A voice whose bar holds only grace beats is an error.

```alphatex
3.3.16{gr} 5.3.4 7.3.4 5.3.8{gr ob} 3.3.2 |
```

## How a voice fills its bar

The beats of a voice in a bar must add up exactly to the time signature. Grace beats count nothing; rests, ties and dead notes count like notes.

| Time signature | A bar holds | For example |
|---|---|---|
| 4/4 (default) | 4 quarters | `:4 3.3 5.3 7.3 5.3` or `:8 3.3*8` or `3.3.2{d} 5.3.4` |
| 3/4 | 3 quarters | `3.3.2{d}` or `:4 3.3 5.3 7.3` |
| 2/4 | 2 quarters | `3.3.2` or `:8 3.3*4` |
| 6/8 | 6 eighths | `:8 3.3*6` or `3.3.4{d} 5.3.4{d}` |
| 12/8 | 12 eighths | `3.3.4{d}*4` |
| 5/4 | 5 quarters | `3.3.2{d} 5.3.2` |

- Too short: alphatex_validate says how much is missing ("add up to 3/4, but the bar is 4/4"). Add notes or rests of that length.
- Too long: move the surplus into the next bar, or shorten a beat.
- `r.1` alone fills a bar in every time signature. In 3/4 a whole note `C4.1` is too long, the lone rest `r.1` is not.
- A bar with no beats at all is allowed and silent, so `| |` adds a silent bar. Do not leave one by accident: two bar lines in a row are easy to mistype.
- `\ac` at the start of a bar makes it a pickup bar, as long as its beats. Use it for the first bar.
- With `\voice`, every voice fills the bar on its own. Fill what a voice does not play with rests.

```alphatex
\ts (6 8) :8 3.3 5.3 7.3 3.3 5.3 7.3 | 3.3.4{d} r.4{d} | \ts (3 4) 3.3.2{d} | r.1 |
```

Two voices on one staff, each filling both bars:

```alphatex
\track ("Guitar") { instrument acousticguitarnylon }
\voice
:8 0.1 1.2 0.1 1.2 0.1 1.2 0.1 1.2 | 0.1.1 |
\voice
3.5.2 2.5 | 3.5.1 |
```
