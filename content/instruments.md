# How to set the sound of a track, the 128 instrument names alphaTab accepts with their numbers, which sounds have strings

## Setting the sound

The sound of a track is set in the braces of `\track`, by name or by number:

```alphatex
\track ("Lead") { instrument distortionguitar }
3.3.4 5.3 7.3 5.3 |
\track ("Keys") { instrument 4 }
C4.1 |
\track ("Drums") { instrument percussion }
\clef (neutral)
:4 36 38 36 38 |
```

- A name is one of the 128 below, written as listed. Letter case is ignored: `DistortionGuitar` is `distortionguitar`.
- A number is 0 to 127, as in General MIDI counted from 0. A number above 127 is an error.
- `percussion` makes the track a drum track. See the topic percussion.
- A track without `instrument` is a steel-string guitar, number 25.
- To change the sound within a track, put the beat effect on the first beat that has the new sound: `3.3.4{instrument overdrivenguitar}`.

## Names that do not exist

alphaTab does not report an unknown name. It plays the track as a piano (number 0), and the staff then has no strings, so every fretted note is an error. alphatex_validate warns with instrument-unknown and proposes names.

| Not a name | Write |
|---|---|
| `piano`, `grandpiano` | `acousticgrandpiano` |
| `guitar`, `acousticguitar`, `steelguitar` | `acousticguitarsteel` |
| `nylonguitar` | `acousticguitarnylon` |
| `electricguitar` | `electricguitarclean`, `overdrivenguitar` or `distortionguitar` |
| `bass`, `bassguitar`, `electricbass` | `electricbassfinger` or `electricbasspick` |
| `drums`, `drumkit` | `percussion` |
| `strings`, `violins` | `stringensemble1` |
| `organ` | `drawbarorgan`, `rockorgan` or `churchorgan` |
| `sax` | `altosax` or `tenorsax` |
| `synth` | `lead1square`, `lead2sawtooth` or `pad2warm` |

## Which sounds have strings

A fretted note needs a staff with strings. alphaTab gives a staff strings according to its sound:

- 24 to 31 (the guitars) and 15: six strings, E4 B3 G3 D3 A2 E2 from string 1 on.
- 32 to 39 (the basses) and 43: four strings, G2 D2 A1 E1. 32 to 39 also get the bass clef.
- 40 to 42, 44, 45, 48 to 51, 105 to 107 and 110 get strings of their own. Do not rely on them: write pitched notes, or set `\tuning`.
- Every other sound has no strings. Write pitched notes for it.
- `\tuning` after `\track` gives any staff the strings you name, from string 1 on: `\tuning (A4 E4 C4 G4)` for a ukulele.

```alphatex
\track ("Ukulele") { instrument acousticguitarnylon }
\tuning (A4 E4 C4 G4)
0.1.4 0.2 0.3 0.4 | (0.1 0.2 0.3 0.4).1 |
```

## The 128 names

Each number with its name:

{{instrument-names}}
