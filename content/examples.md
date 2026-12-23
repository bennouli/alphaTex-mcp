# Complete scores to copy from: guitar riff, melody with a pickup, piano, drums, a band of three tracks, a song with chords and lyrics, repeats with endings

Every score here is complete and valid. Copy the structure and change the notes.

## Guitar riff in tablature, with effects and a repeat

Palm mute `{pm}`, hammer-on `{h}`, slide `{sl}`, bend `{b (0 4)}` and vibrato `{v}` are note effects, so they stand before the duration.

```alphatex
\title ("Riff in E minor")
\tempo (120)
\track ("Guitar") { instrument distortionguitar }
\staff {tabs}
\ro :8 0.6{pm} 0.6{pm} 3.6 0.6{pm} 5.6 0.6{pm} 3.6{h} 5.6 |
0.6{pm}.8 0.6{pm} 7.5{sl} 9.5 7.5.4 5.5{b (0 4)}.4 |
\rc (2) :8 0.6{pm} 0.6{pm} 3.6 0.6{pm} 5.6 3.6 (0.6 2.5 2.4{v}).4 |
```

## Melody with a pickup, a key signature and ties

```alphatex
\title ("Waltz with a pickup")
\tempo (132)
\track ("Violin") { instrument violin }
\staff {score}
\ks (G) \ts (3 4) \ac D4.4 |
G4.2 B4.4 | D5.2{d} | D5{t}.4 C5.4 A4.4 | G4.2 r.4 |
```

## Piano, two staves

The key signature and the clef are written for each staff.

```alphatex
\title ("Piano, two hands")
\tempo (80)
\track ("Piano") { instrument acousticgrandpiano }
\staff {score}
\clef (G2) \ks (F)
(F4 A4 C5).2{dy mp} (E4 G4 C5).2 | (F4 A4 D5).2 (F4 Bb4 D5).2 | :8 C5 D5 C5 Bb4 A4.4 G4.4 | (F4 A4 C5).1 |
\staff {score}
\clef (F4) \ks (F)
F2.2 C3.2 | D3.2 Bb2.2 | C3.2 C2.2 | F2.1 |
```

## Drums

```alphatex
\title ("Drum beat with a fill")
\tempo (110)
\track ("Drums") { instrument percussion }
\clef (neutral)
:8 (36 42) 42 (38 42) 42 (36 42) (36 42) (38 42) 46 |
(36 42) 42 (38 42) 42 :16 38 38 48 48 47 47 45 45 |
:4 (36 49) r :2 r |
```

## A band: guitar, bass and drums

Each track writes the same number of bars. The section mark and the tempo stand in the first track.

```alphatex
\title ("Three tracks")
\tempo (100)
\track ("Guitar") { instrument electricguitarclean }
\staff {score tabs}
\section ("Verse")
(0.1 1.2 0.3 2.4 3.5).2 (0.1 1.2 0.3 2.4 3.5).2 | (3.1 0.2 0.3 0.4 2.5 3.6).1 |
\track ("Bass") { instrument electricbassfinger }
\staff {tabs}
3.3.4 3.3 5.4.8 5.4 3.3.4 | 3.4.4 3.4 3.4.8 2.4 3.4.4 |
\track ("Drums") { instrument percussion }
\clef (neutral)
:8 (36 42) 42 (38 42) 42 (36 42) 42 (38 42) 42 | (36 42) 42 (38 42) 42 (36 42) 42 (38 42) 46 |
```

## A song with chord names and lyrics

`{ch "C"}` writes a chord name over its beat. `\lyrics` is a staff tag: its syllables go to the notes in order, and a rest takes none.

```alphatex
\title ("Row, row, row your boat")
\tempo (100)
\track ("Voice") { instrument choiraahs }
\staff {score}
\lyrics ("Row, row, row your boat, gent- ly down the stream")
\ts (6 8) C4.4{d ch "C"} C4.4{d} | C4.4 D4.8 E4.4{d} | E4.4{ch "G"} D4.8 E4.4 F4.8 | G4.2{d ch "C"} |
```

## Repeats with a first and a second ending

`\ae (1)` marks the bar played the first time through, `\ae (2)` the bar played the second time.

```alphatex
\tempo (120)
\ro 3.3.4 5.3 7.3 5.3 | \ae (1) \rc (2) 7.3.2 5.3.2 | \ae (2) 3.3.1 |
```

## Triplets, dotted notes and a time signature change

```alphatex
\tempo (90)
\track ("Flute") { instrument flute }
\staff {score}
:8{tu 3} C5 D5 E5 F5 G5 A5 :4 G5{d} E5.8 | \ts (3 4) C5.2{d} | \ts (4 4) r.1 |
```
