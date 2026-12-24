# alphatex-mcp

An MCP server that helps AI models write valid [alphaTex](https://alphatab.net/docs/alphatex/introduction), the text notation of [alphaTab](https://alphatab.net) for guitar tabs and sheet music.

The model writes the score itself. The server checks it, explains each problem so that the model can fix it, serves a reference of the language, and draws the score as an image. It runs on your machine and speaks MCP over stdio.

![Four bars for guitar in notation and tablature, drawn by alphatex_render](docs/night-drive.png)

## What "valid" means here

A score is valid when alphaTab reads it without an error and our own rules find none either. The rules catch what alphaTab lets pass:

- Every voice fills every bar exactly. Only a pickup bar (`\ac`) may be shorter, and a free-time bar (`\ft`) may have any length.
- No tag takes a note for its argument. In `\section "Verse" C4 D4` the note C4 becomes a part of the tag, and alphaTab does not say so. With `\section ("Verse") C4 D4` it stays a note.
- All tracks agree about the time signatures, no value is nonsense (such as a negative fret), and there is at least one note or rest.
- A valid score can still have warnings. Valid does not mean that it sounds good, that a hand can play it, or that it is what you asked for.

## Install

You need Node.js 22 or later. The package is not on npm yet, so install it from a local checkout:

```sh
git clone https://github.com/bennouli/alphaTex-mcp.git
cd alphaTex-mcp
npm ci
npm run build
```

In the examples below, replace `/path/to` with the folder that holds your checkout.

**Claude Code**

```sh
claude mcp add --scope user alphatex -- node /path/to/alphaTex-mcp/dist/server.js
```

**Claude Desktop** (not tested yet): add this to `claude_desktop_config.json` (Settings, Developer, Edit Config) and restart the app.

```json
{
  "mcpServers": {
    "alphatex": {
      "command": "node",
      "args": ["/path/to/alphaTex-mcp/dist/server.js"]
    }
  }
}
```

**Any other client with stdio servers**: the command is `node`, the only argument is the path to `dist/server.js`. The working directory does not matter.

**Once published** on npm, no checkout is needed: the command becomes `npx` with the arguments `-y alphatex-mcp`, for example `claude mcp add --scope user alphatex -- npx -y alphatex-mcp`. This does not work yet.

Then ask for music in plain words, such as "Write me a short guitar riff in alphaTex". The server's instructions tell the model to read the basics, validate, and draw the result.

## Tools

All three only read. The examples are copied from a run.

### alphatex_validate

Takes `alphatex`, the text of the score. Returns a report as text and as structured content. Both say which checks did not run and why (`coverage`), and what to do next (`nextStep`).

```
\title ("Riff")
\track ("Guitar")
\ts (4 4)
3.3.4 5.3.4 7.3.4 |
:8 3.3 5.3 7.3 5.3 3.3 5.3 7.3 5.3 |
```

```
INVALID: 1 error, 0 warnings. 1 track (Guitar), 2 bars, 4/4.

error bar-too-short at line 4, column 1 (track 1, staff 1, bar 1, voice 1)
  The notes and rests add up to 3/4, but the bar is 4/4. Add 1/4, for example the rest r.4.
  If this bar is meant as a pickup, write \ac at its start.
  4 | 3.3.4 5.3.4 7.3.4 |
    | ^^^^^^^^^^^^^^^^^
  see: durations, \ac

All checks ran. Fix the error and call alphatex_validate again.
```

### alphatex_reference

Without arguments it returns the basics of alphaTex and the list of topics. `topics` returns tags, properties and guides in full. `search` looks for a word. For `{ "search": "tuplet" }`:

```
Search "tuplet", hits: 4.
durations (guide): Duration values, dots, tuplets, multipliers, ties, grace notes, and how a voice fills its bar
tu (duration property): tu (simple:3|5|6|7|9|10|12) ; tu (numerator:number denominator:number) — Tuplet
tu (beat property): tu (simple:3|5|6|7|9|10|12) ; tu (numerator:number denominator:number) — Tuplet
percussion (guide): Drums: how drum notes are written, drum numbers, rolls (double stroke, buzz), flams, drags and other rudiments, sticking, hands and feet in two voices, swing, odd meters, practice sheets, patterns, drum names
```

### alphatex_render

Takes `alphatex` and optionally `tracks`, `startBar` and `barCount`. Returns PNG images, 900 pixels wide. This score gives the image at the top of this page and the text below:

```
\title ("Night Drive")
\tempo (96)
\track ("Guitar") { instrument electricguitarclean }
\staff {score tabs}
:8 0.6 2.5 2.4 0.3 0.2 0.3 2.4 2.5 |
3.6 2.5 0.4 0.3 3.1 0.3 0.4 2.5 |
3.5 2.4 0.3 1.2 0.1 1.2 0.3 2.4 |
(0.6 2.5 2.4 0.3 0.2 0.1).1 |
```

```
Rendered with alphaTab 1.9.0 (alphatab.net): bars 1 to 4 of 4, track 1 (Guitar), 1 image.
VALID: 0 errors, 0 warnings. 1 track (Guitar), 4 bars, 4/4.
```

A long score comes in parts, and the text names the `startBar` that continues it.

The server also offers the prompt `write_score` and two resources to attach: `alphatex://reference/basics` and `alphatex://reference/full`.

## Environment variables

| Variable | Effect | Default |
|---|---|---|
| `ALPHATEX_MCP_MAX_IMAGES` | Most images in one result | 1; 8 for Claude Code |
| `ALPHATEX_MCP_MAX_IMAGE_CHARS` | Most base64 characters of images in one result | 140,000; 900,000 for Claude Code |
| `ALPHATEX_MCP_FONT_DIR` | A folder of extra font files (`.otf`, `.ttf`, `.ttc`) for scripts beyond Latin, Greek and Cyrillic | none |

A value that makes no sense stops the server at the start with a message.

## Limits

alphaTab runs in a child process of its own, because some texts make it use up all memory. A text over a limit gets an error that names the limit and the measured value.

| Limit | Value |
|---|---|
| Length of the text | 100,000 characters |
| Beats that `*n` repeats, a chord counted once for each of its notes and an effect counted too | 50,000 |
| Bars of the longest track, times the voices of all staves of all tracks, counted from the bar lines and tags | 20,000 |
| Time to validate or to look something up | 5 seconds |
| Time to draw | 20 seconds |
| Memory (heap) of the child process | 512 MB |

When the child process runs out of time or memory, the call gets an error and the next call gets a new process. When the client cancels a call that waits, the call is dropped. When it cancels a call that runs, the child process is ended, so that the next call does not wait for it.

A huge score that passes the first three limits might still exhaust the memory. The child process then aborts, and on Linux that can leave a core file, for example in `/var/lib/systemd/coredump`. To avoid this, start the server with core files off: `sh -c 'ulimit -c 0; exec node /path/to/alphaTex-mcp/dist/server.js'`.

## What has been verified

- Run in CI on Linux, macOS and Windows, each with Node 22 and 24: the test suite.
- Run on Linux x64 with Node 24: an install of the packed package into an empty folder, and Claude Code (headless, Claude Haiku 5.5), which read the reference, validated and drew a riff.
- Not tested: Claude Desktop. The default of one image per result is chosen for its documented limit.

## Benchmark

Models write more valid scores with the server than without it. Each of 30 requests, such as "an 8-bar jazz waltz for drums", went to three models three times with the server and three times without any tools. A trial passes when the final score is valid and has the tracks, bars and time signatures that were asked for.

| Model | Passed without the server | Passed with it | Difference in points (95% interval) |
| --- | --- | --- | --- |
| Claude Haiku 5.5 | 12% | 100% | 87.8 (78.9 to 95.6) |
| Claude Sonnet 5.6 | 88% | 99% | 11.1 (3.3 to 18.9) |
| Claude Opus 5.6 | 89% | 100% | 11.1 (3.3 to 20.0) |

540 trials on 23 and 24 December 2026, with alphaTab 1.9.0, through Claude Code without its built-in tools. What to keep in mind:

- The server's own checker is the judge. By alphaTab's errors alone, the scores without the server are valid in 23%, 88% and 89% of trials.
- A trial with the server costs more: 1.7 times as much with Haiku, 2.6 with Sonnet and 3.8 with Opus, by Claude Code's own count.
- Only Claude models were tested, and nobody judged how the music sounds.
- The one failure with the server was an answer that ended without the score.

The requests, all answers and the full report are in [benchmark/](benchmark/README.md) and [its results](benchmark/results/2026-12-24/report.md).

## The alphaTab credit

alphaTab draws a small "alphaTab.net" at the end of the first line of music when a score has more than 10 bars or shows more than 2 tracks. This server never crops, covers or removes it, and you should not either: alphaTab is free to use, and its maintainers [ask that the credit stays visible](https://alphatab.net/docs/attribution). Removing it needs their permission.

## Development

```sh
npm run build          # compile to dist/
npm run typecheck
npm test               # build, then the whole suite
npm run coverage       # the same with coverage, in coverage/lcov.info
npm run test:oracle    # the suite and long comparisons with alphaTab on random scores
npm run test:package   # pack, install into an empty folder and use it there; needs the npm registry
```

The words used in the code and the messages are defined in [GLOSSARY.md](GLOSSARY.md). How to move to a new alphaTab is in [docs/upgrading-alphatab.md](docs/upgrading-alphatab.md).

## Licence

MIT, see [LICENSE](LICENSE). alphaTab, resvg and the fonts keep their own licences, see [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md).
