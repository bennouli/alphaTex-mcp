# Benchmark

Measures whether the server helps models write valid alphaTex. The same 30 requests go to each model twice: without tools (baseline) and with the three tools of the server (server). The server's own checker judges the final score offline.

This folder is not part of the npm package, and `npm test` of the package does not run its tests. It uses the packages installed in the parent folder and the build in `dist/`, so run `npm ci` and `npm run build` there first. Node 22.18 or later.

All commands run in `benchmark/`:

| Command | What it does |
|---|---|
| `npm test` | The tests of the benchmark. They call no model. |
| `npm run isolation -- --results results/isolation` | Asks one session of each arm what it can see. It fails when the answer holds a personal detail. |
| `npm run trials -- --results results/<name> --trials 3` | Runs the trials that the folder still lacks. |
| `npm run report -- --results results/<name>` | Judges the answers and writes `report.md` and `report.json`. |

**Trials cost.** They use the Claude plan that Claude Code is signed in with. `--trials 3` with everything else left out is the whole benchmark, 540 trials. `--dry-run` lists the trials without running them. `--prompts`, `--models`, `--arms` and `--jobs` narrow a run or speed it up.

**Stopping and going on.** Each finished trial is one JSON file and is never run again. A trial that failed for an outside reason, such as a usage limit, is noted in `not-counted.jsonl` and run again later. A run stops at the first usage limit, at a failed sign-in, and after three such failures in a row. The same command goes on where it stopped.

**One folder, one set of conditions.** `conditions.json` holds the server build, the prompts, the system prompt and the turn limit. The runner refuses to add trials made under other conditions. It works with a copy of the build in the temporary folder, so building the package during a run changes nothing.

**Isolation.** A trial runs in an empty temporary folder with no built-in tools, settings, memory, skills, plugins or other servers. One thing gets through: Claude Code tells the model the email address of the account it is signed in with, the same in both arms, and no flag was found that stops it. To avoid it, create a token with `claude setup-token` and set it as `CLAUDE_CODE_OAUTH_TOKEN`. The trials then use an empty configuration folder. This way has not been tried with a valid token.

**What the files hold.** Final answers, counts and times. Email addresses, the home directory and the names of the account are replaced before anything is written. Transcripts are not kept.

**What passes.** The primary score counts a trial whose final score, the last fenced block of the answer, is valid by the full rules and on task: the number of tracks, at least the number of bars (a pickup bar does not count), the time signatures in order, and no pickup or free-time bar unless the request asks for one. Musical quality is not measured.
