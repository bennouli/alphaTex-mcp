# alphaTex MCP

Helps AI models write correct music scores in alphaTex, the text notation language of alphaTab.

## Language

**Valid**:
A score with no errors. A valid score may still have warnings.
_Avoid_: Correct, playable, well-formed

**Error**:
A problem that makes a score not valid. Either alphaTab rejects the text, the score has no notes or rests, a voice does not fill a bar, tracks disagree about a time signature, a tag swallows a note, or a value makes no musical sense, such as a negative fret.

**Warning**:
Something suspicious in a score that does not stop it from being valid.

**Fills**:
A voice fills a bar when its note and rest lengths add up exactly to the time signature. A pickup bar may be shorter, a free-time bar may have any length, and a single whole rest fills any bar.

**Full-bar rest**:
A single whole rest standing alone in a voice's bar. It fills the bar in any time signature.

**Pickup bar**:
A bar marked as deliberately shorter than its time signature, wherever it stands in the score.
_Avoid_: Anacrusis, upbeat

**Silent bar**:
A bar in which a voice has no notes or rests at all. It is not an error.
_Avoid_: Blank bar, missing bar

**Accepted**:
alphaTab read the text into a score without raising an error. An accepted score is not yet known to be valid, because the other kinds of error are checked separately.
_Avoid_: Valid, parsed

**Engine**:
The child process that loads alphaTab and answers the server's requests. The server replaces it when it dies or exceeds its time limit.
_Avoid_: Worker, backend

**Problem**:
One finding of a report: an error or a warning with an id, a message and, where it is known, a position in the text. alphaTab's own diagnostics become problems with the ids AT000 to AT999.
_Avoid_: Issue, diagnostic (that is alphaTab's word for its own findings)

**Finding**:
What a rule or alphaTab found, before the report lists it. Only a listed finding becomes a problem: it then gets its final wording and its excerpt.
_Avoid_: Raw problem, result

**Excerpt**:
The source line of a problem with the place marked underneath by carets. A long line is cut around the place.
_Avoid_: Snippet (that is an example of the reference), context

**Original**:
alphaTab's own message for a problem whose message is ours, kept so that nothing alphaTab said is lost.

**Tool error**:
An answer that says nothing was checked: a text over a limit, a time-out, an engine that died, or arguments of the wrong shape. An invalid score is not a tool error: it gets a normal report.

**Stage**:
How far alphaTab got with a text: not read, syntax error, semantic error, exception, or parsed. The stage decides which checks can run.

**Check**:
One group of rules of the checker. A report says for every check whether it ran, ran in part (up to the first syntax error, or without the bars whose time signature is open), or did not run.
_Avoid_: Pass, validation step

**Coverage**:
The sentences of a report that say which checks did not run in full, and why. "All checks ran." when nothing is missing.

**Next step**:
The sentence of a report that says what to do now: fix and validate again, or render. A score without an error that was not checked in full gets none.

**Swallowed**:
Said of a note, chord, rest or drum name that alphaTab read as an argument of the tag before it, so that it is missing from the score. It happens to tags whose arguments stand without parentheses.
_Avoid_: Eaten, lost, consumed

**Bare arguments**:
Arguments of a tag without parentheses around them, such as `\section "Verse"`. alphaTab accepts them. Our guides never write them, because a tag with bare arguments can swallow the next note.

**Cut**:
A place where alphaTab made two bars of what was written as one: at a tag or a stray dot in the middle of a bar.
_Avoid_: Split bar (say that the bar was cut)

**Walk**:
The checker's own reading of the syntax tree, which says for every written bar which track, staff, bar and voice of the score it became. It gives the problems their positions.
_Avoid_: Mapping pass, AST visitor

**Fail closed**:
When the walk does not match the score that alphaTab built, or a check itself fails, the report says so as an error and the score is not called valid.

**Limit**:
A bound on a text that is checked before alphaTab reads it: characters, repeated beats, and bar-and-track cells. A text over a limit gets a tool error, not a report.

**Bar-and-track cell**:
One bar of one voice of one staff, which alphaTab creates even when nothing is written in it. A text has as many as the bars of its longest track, times the voices of all staves of all tracks. They are counted on the raw text, and the count may come out too high.

**Repeated beats**:
What the multipliers (`*n`) of a text add up to, where a chord counts once for each of its notes and an effect counts too. It is counted on the raw text and may come out too high, never too low.
_Avoid_: Expanded beats

**Trailing silence**:
The last bars of a track in which it has no note, rest or simile mark while another track still plays. It is a warning.

**Topic**:
A name under which the reference holds something to read: a tag with its backslash (`\ts`), a property without one (`tu`), or a guide (`durations`). A tag and a property of the same name are two topics.
_Avoid_: Keyword, page

**Entry**:
What the reference holds for one tag, one property or one guide: a short description, signatures, text and examples. One topic can name several entries, because properties of different kinds share names.

**Guide**:
An entry written by us and kept in `content/`: basics, durations, percussion, instruments, examples. Every other entry is alphaTab's own text, served unchanged.
_Avoid_: Concept page, own topic

**Snippet**:
An example of alphaTab's that is not a complete score: alphaTab accepts it, and only our own rules find errors in it, mostly a bar that is not filled. It is served unchanged, with that status.
_Avoid_: Fragment, excerpt (that is the marked source line of a problem)

**Complete example**:
An example that the checker finds valid. Every example of a guide is one, and raises no warning either.

**System**:
One line of music across the page: the same bars of every track shown, one below the other. alphaTab lays a score out as systems, and images are cut only between them.
_Avoid_: Row, line, partial

**Header**:
What alphaTab draws above the first system: title, credits of the authors, tunings and chord diagrams. It always stays in one image with the first system.

**Credit**:
The small "alphaTab.net" that alphaTab draws at the right end of the first system of a render, when the score has more than 10 bars or more than 2 tracks are shown. It is never cropped, hidden or covered.
_Avoid_: Watermark, attribution

**Image budget**:
How many images and how many base64 characters one result may hold. It depends on the client, and the environment can replace it.
_Avoid_: Limit (that is a bound on a text)

**Continuation**:
The call that shows the bars a result left out: a new render from the next start bar, with its own header and credit.
_Avoid_: Next page
