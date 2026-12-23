# Upgrading alphaTab

The server is built on one exact version of alphaTab. The checker follows private bookkeeping of alphaTab's importer, and many messages and guide texts are tied to what that version does. So an upgrade is a deliberate change. A bot may open the pull request, but nothing merges automatically.

## Steps

1. Set `@coderline/alphatab` and `@coderline/alphatab-language-server` in `package.json` to the same exact version, never a range, and run `npm install`.
2. Set `ALPHATAB_VERSION` in `src/limits.ts` to that version, and update the version and the source link in `THIRD-PARTY-NOTICES.md`.
3. Run the gates below. Read every failure as a question about what alphaTab changed. Do not just record the new value.
4. Compare the Noto fonts in alphaTab's repository (`packages/alphatab/font`, at the tag of the version) with `fonts/`.
5. Look at a few rendered scores: a long one, one with several tracks, one with lyrics and one with drums. The "alphaTab.net" credit must be whole.
6. Raise the version of this package. A minor version of alphaTab is a minor version of the server.

## Gates

An upgrade ships only when all of these pass.

| Gate | Command | Where |
|---|---|---|
| Rules of the checker, and its walk through the syntax tree against alphaTab's own bookkeeping | `npm test` | `tests/check/`, `tests/walk.test.ts` |
| The same comparison on thousands of random scores | `npm run test:oracle` | `tests/upgrade/` |
| The status of every example in alphaTab's documentation, against the recorded counts | `npm test` | `tests/reference-index.test.ts` |
| Every statement and example of our guides | `npm test` | `tests/reference-basics.test.ts`, `tests/reference-guides.test.ts` |
| The tags that swallow a note after bare arguments, found by trying every tag against the parser | `npm test` | `tests/check/swallowed.test.ts` |
| The number of bars, staves and voices that alphaTab makes of a text, against our count on the raw text | `npm test` and `npm run test:oracle` | `tests/bar-cells.test.ts`, `tests/upgrade/` |
| Every fix that a message names: the test follows it and validates again | `npm test` | `tests/check/advice.test.ts`, `tests/check/rest-advice.test.ts` |
| Every message we rewrite, from an input that makes alphaTab produce it | `npm test` | `tests/check/rewrite.test.ts`, `tests/check/messages.test.ts` |
| Rendering | `npm test` | `tests/render.test.ts`, `tests/render-tool.test.ts` |
| The version the server names is the installed and the pinned one | `npm test` | `tests/alphatab-version.test.ts` |
| The licence terms are the recorded ones | `npm test` | `tests/licences.test.ts` |
| One copy of alphaTab in an installed package, and all three tools work there | `npm run test:package` | `tests/package/` |

The walk is compared with private members of alphaTab's importer. When these are gone, the test fails. It does not skip.

## When the licence test fails

The test compares the `license` field and the SHA-256 of `LICENSE` and `LICENSE.header` of both packages with recorded values. `LICENSE.header` is included because it holds alphaTab's rule about the attribution in rendered scores.

A failure means that the terms changed. A person reads the new terms and decides whether this server still keeps them, above all the rules for the credit in the image (https://alphatab.net/docs/attribution). Only then are the new values recorded, with the date, in `tests/licences.test.ts`, and `THIRD-PARTY-NOTICES.md` is updated.
