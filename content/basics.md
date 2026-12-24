# How to write a valid score: structure, note kinds, durations, bars, rests, chords, three minimal scores, common mistakes

Read this before you write alphaTex. Check every score with alphatex_validate.

## 1. How a score is built

A score is plain text: tags, then bars of beats. Line breaks and extra spaces mean nothing. Comments are `// to the end of the line` and `/* ... */`.

- A tag is a backslash, a name and arguments: `\title ("Song")`, `\tempo (120)`. Text stands in double quotes.
- Arguments always stand in parentheses, one as well as many: `\ts (3 4)`, `\tuning (E4 B3 G3 D3 A2 D2)`. alphaTab also reads them bare, but then it can take the note after them for one more argument, and that note is gone.
- Write the score tags first: `\title`, `\subtitle`, `\artist`, `\tempo`.
- `\track ("Name") { instrument acousticgrandpiano }` starts a track and sets its sound: one of the 128 names in the topic instruments, or a number from 0 to 127. A score without `\track` is one steel-string guitar.
- `\staff` starts a staff of the track. A piano has two, one for each hand. `\staff {score}` shows notation, `\staff {tabs}` tablature, `\staff {score tabs}` both.
- Staff tags follow `\track` or `\staff`, before the first note: `\tuning (E4 B3 G3 D3 A2 D2)`, `\capo (2)`.
- Bar tags stand at the start of a bar, before its first beat: `\ts (3 4)`, `\ks (D)`, `\tempo (90)`, `\clef (F4)`, `\ro`, `\rc (2)`, `\ac`, `\section ("Verse")`.
- A bar is beats separated by spaces and ended by `|`. A beat is one note, one chord or one rest.
- Each track writes all of its bars, one track after the other. The time signature, the repeats and the pickup of a bar hold for all tracks: write them in the first track.

The order, in a complete score:

```alphatex
\title ("Song")   // score tags
\tempo (120)
\track ("Guitar") { instrument electricguitarclean }   // first track
\tuning (E4 B3 G3 D3 A2 E2)   // its staff tags
\ts (3 4) 0.6.4 2.5 2.4 | 0.6.2{d} |   // its bars
\track ("Bass") { instrument electricbassfinger }   // next track, with as many bars
0.4.2{d} | 0.4.2{d} |
```

## 2. Notes: three kinds, one kind per staff

- Fretted: `fret.string`. `3.6` is fret 3 on string 6. String 1 sounds highest: on a guitar string 6 is the low E and `0.1` the open high E. A dead note is `x.3`, with a lower-case x.
- Pitched: note name, accidental, octave. `C4` is middle C; `F#3` and `Bb3` carry an accidental. `c4` is the same note as `C4`.
- Percussion: a drum number, such as `36` kick, `38` snare, `42` closed hi-hat. Before you write drums, always read the topic percussion too: it has rolls, flams, sticking, toms, swing, and hands and feet. A drum roll is not a row of notes but one note with slashes: `38{tp 1}` is a double stroke, RR or LL.

The first note decides the kind of its staff. A note of another kind on the same staff is an error: start another `\staff` or `\track` for it.

Fretted notes need strings. Guitar sounds (24 to 31) have six: E4 B3 G3 D3 A2 E2. Bass sounds (32 to 39) have four: G2 D2 A1 E1. `\tuning` names other strings, from string 1 on. Most other sounds, a piano for one, have no strings: write pitched notes for them.

Effects stand in braces.

- A note effect stands right after its note, before the duration: `3.3{h}.4` hammer-on or pull-off to the next note, `{sl}` slide, `{b (0 4)}` bend by a whole tone, `{v}` vibrato, `{pm}` palm mute, `{lr}` let ring, `{st}` staccato, `{ac}` accent, `{g}` ghost note, `{t}` tie to the note before.
- A beat effect stands after the duration: `3.3.4{d}` dotted, `{tu 3}` triplet, `{dy mf}` dynamics, `{txt "text"}`, `{ch "Am"}` chord name. Several share one pair of braces: `3.3.4{d dy f}`.
- The topic list names them all under note properties and beat properties.

## 3. Durations

A duration is a number: `1` whole, `2` half, `4` quarter, `8` eighth, `16`, `32`, `64`. A number in between is an error: a triplet is not `3`.

- It follows its note after a dot: `3.3.4` is fret 3, string 3, a quarter. Also `C4.8`, `r.2`, and once for a whole chord: `(0.1 1.2).2`.
- A beat without a duration takes that of the beat before: `3.3.8 5.3 7.3 5.3` is four eighths. A score starts with quarters. The duration carries on over bar lines and into the next voice, staff and track: give the first beat of each its own duration.
- `:8` sets the duration for the beats after it: `:8 3.3 5.3 7.3 5.3`.
- A drum number takes no dot and duration, because `36.4` is fret 36 on string 4. Write `:4 36 38`.
- Dotted: `3.3.4{d}` lasts 3/8. Double dotted: `{dd}`.
- Triplet: `{tu 3}` on each of the three beats: `3.3.8{tu 3} 5.3.8{tu 3} 7.3.8{tu 3}` lasts one quarter. For a run: `:8{tu 3} 3.3 5.3 7.3`, which holds until the next `:`.
- `3.3.8*4` is the same beat four times.
- A tie lengthens the note before: fretted `-.3.4` (on string 3), pitched `C4{t}.4`.

The topic durations has the rest.

## 4. Bars

Every bar holds exactly what its time signature says. More is an error, less is an error. A bar of 4/4 holds 4 quarters, or 8 eighths, or any mix that adds up to 4/4. Count every bar before you close it with `|`: `3.3.4{d} 5.3.8 7.3.2 |` is 3/8 + 1/8 + 4/8.

- `\ts (3 4)` at the start of a bar sets 3/4 from that bar on. Without it a score is in 4/4.
- Pickup: `\ac` at the start of the first bar lets it be shorter: `\ac 3.3.4 | 3.3.2 5.3.2 |`.
- Repeat: `\ro` at the start of its first bar, `\rc (2)` at the start of its last bar (2 = played twice).
- Two voices on one staff: `\voice`, all bars of the first voice, `\voice`, all bars of the second. Each voice fills each of its bars.
- All tracks have the same number of bars.

## 5. Rests

`r` is a rest and takes a duration like a note: `r.4`, `r.8`, `:8 3.3 r 5.3 r`. It is a lower-case r.

`r.1` alone in a bar is a full-bar rest: it fills the bar in every time signature, 3/4 and 6/8 too. A bare `r` is no bar of rest: it lasts as long as the beat before it.

## 6. Chords

Notes that sound together stand in parentheses, separated by spaces, with one duration after the closing parenthesis: `(0.1 1.2 0.3 2.4 3.5).2`, `(C4 E4 G4).1`, `(36 42).8`. A beat effect follows the duration: `(0.3 2.4).4{d}`. A note effect follows its note inside: `(5.3{h} 7.4).4`.

## 7. Three minimal scores

Guitar, as notation and tablature:

```alphatex
\title ("Guitar")
\tempo (100)
\track ("Guitar") { instrument acousticguitarsteel }
\staff {score tabs}
3.6.4 2.5 0.4 0.3 | (0.1 1.2 0.3 2.4 3.5).2 r.2 |
```

Piano, one staff for each hand:

```alphatex
\title ("Piano")
\tempo (90)
\track ("Piano") { instrument acousticgrandpiano }
\staff {score}
\clef (G2)
C4.4 E4 G4 C5 | (C4 E4 G4).2 r.2 |
\staff {score}
\clef (F4)
C3.2 G3 | C3.1 |
```

Drums: kick 36, snare 38, closed hi-hat 42, crash 49.

```alphatex
\title ("Drums")
\tempo (100)
\track ("Drums") { instrument percussion }
\clef (neutral)
:8 (36 42) 42 (38 42) 42 (36 42) 42 (38 42) 42 | :4 (36 49) 38 :2 r |
```

## 8. The commonest mistakes

- A fret without a string. Wrong: `:4 3.3 5 7.3 5.3 |` Right: `:4 3.3 5.3 7.3 5.3 |`
- A `#` comment. Wrong: `3.3.1 | # outro` Right: `3.3.1 | // outro`
- A markdown fence: send the alphaTex alone, with no line of three backticks around it.
- Commas. Wrong: `(0.1, 1.2).1 |` Right: `(0.1 1.2).1 |`
- A bare `r` for a silent bar. Wrong: `:4 3.3 5.3 7.3 5.3 | r |` Right: `:4 3.3 5.3 7.3 5.3 | r.1 |`
- An instrument name alphaTab does not know. `piano`, `guitar`, `bass` and `drums` are not names, and alphaTab plays an unknown name as a piano without saying so. Wrong: `\track ("Lead") { instrument guitar } 3.3.1 |` Right: `\track ("Lead") { instrument distortionguitar } 3.3.1 |`
- A bar tag after the first beat, which cuts the bar in two. Wrong: `3.3.2 \tempo (90) 5.3.2 |` Right: `\tempo (90) 3.3.2 5.3.2 |`
- Two arguments without parentheses. Wrong: `\ts 3 4 3.3.2{d} |` Right: `\ts (3 4) 3.3.2{d} |`
- An argument without parentheses, which swallows the note after it. Wrong: `\section "Verse" C4.4 D4 E4 F4 |` Right: `\section ("Verse") C4.4 D4 E4 F4 |` Wrong: `\tuning piano C4.4 D4 E4 F4 |` Right: `\tuning (piano) C4.4 D4 E4 F4 |`
- A time signature change written only in a later track: the bars after it keep the old one. Wrong: `\track ("A") 3.3.1 | 3.3.2{d} | 3.3.2{d} | \track ("B") 3.3.1 | \ts (3 4) 3.3.2{d} | 3.3.2{d} |` Right: `\track ("A") 3.3.1 | \ts (3 4) 3.3.2{d} | 3.3.2{d} | \track ("B") 3.3.1 | 3.3.2{d} | 3.3.2{d} |`
- A note effect after the duration. Wrong: `3.3.4{h} 5.3.4 r.2 |` Right: `3.3{h}.4 5.3.4 r.2 |`
- A duration on a drum number. Wrong: `\track ("Drums") { instrument percussion } 36.4 38.4 36.4 38.4 |` Right: `\track ("Drums") { instrument percussion } :4 36 38 36 38 |`
- An upper-case `X` or `R`. Wrong: `X.3.2 R.2 |` Right: `x.3.2 r.2 |`
- A triplet as a duration. Wrong: `3.3.3 5.3.3 7.3.3 r.4 r.2 |` Right: `3.3.8{tu 3} 5.3.8{tu 3} 7.3.8{tu 3} r.4 r.2 |`
