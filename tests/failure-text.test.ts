import { describe, expect, it } from 'vitest';
import { grouped, referenceDescription, renderDescription, validateDescription } from '#dist/texts.js';
import { failureText } from '#dist/tools/failure-text.js';

describe('the text of a tool error', () => {
  it('a limit: the code, the measured value, the limit and what to do', () => {
    // The example of the specification.
    expect(failureText({ code: 'too-many-beats', limit: 50_000, measured: 1_000_000_003 })).toBe(
      'too-many-beats: the *n multipliers add up to 1,000,000,003 beats, where a chord counts once for each of its notes and an effect counts too; the limit is 50,000. Use smaller multipliers.',
    );
    expect(failureText({ code: 'input-too-long', limit: 100_000, measured: 123_456 })).toBe(
      'input-too-long: the text has 123,456 characters; the limit is 100,000. Shorten the score, or validate it in parts.',
    );
    expect(failureText({ code: 'too-many-bar-cells', limit: 20_000, measured: 30_000 })).toBe(
      'too-many-bar-cells: the text has 30,000 bar-and-track cells (the bars of its longest track, times the voices of all staves of all tracks); the limit is 20,000. Write fewer bars or fewer tracks, or validate the score in parts.',
    );
  });

  it('a count beyond all numbers is still a count', () => {
    expect(failureText({ code: 'too-many-beats', limit: 50_000, measured: Infinity })).toBe(
      'too-many-beats: the *n multipliers add up to ∞ beats, where a chord counts once for each of its notes and an effect counts too; the limit is 50,000. Use smaller multipliers.',
    );
  });

  it('a time-out: the limit in seconds', () => {
    expect(failureText({ code: 'timed-out', limitMs: 5_000 })).toBe(
      'timed-out: alphaTab did not finish with this score within 5 seconds, so there is no result. Shorten or simplify the score and call the tool again.',
    );
    expect(failureText({ code: 'timed-out', limitMs: 1_000 })).toContain('within 1 second,');
    expect(failureText({ code: 'timed-out', limitMs: 300 })).toContain('within 0.3 seconds,');
  });

  it('an engine that died: the memory limit as the likely cause', () => {
    expect(failureText({ code: 'engine-exited' })).toBe(
      'engine-exited: the process that runs alphaTab stopped while it worked on this score, most likely at its memory limit of 512 MB, so there is no result. Shorten or simplify the score and call the tool again.',
    );
  });

  it('an engine that gave no answer to a reference request: no word of a score', () => {
    expect(failureText({ code: 'timed-out', limitMs: 5_000 }, 'reference')).toBe(
      'timed-out: the reference was not ready within 5 seconds, so there is no result. Call alphatex_reference again.',
    );
    expect(failureText({ code: 'engine-exited' }, 'reference')).toBe(
      'engine-exited: the process that runs alphaTab stopped while it built the reference, so there is no result. Call alphatex_reference again.',
    );
    expect(failureText({ code: 'engine-exited' }, 'validate')).toBe(failureText({ code: 'engine-exited' }));
  });

  it('an engine that gave no answer to a render request: what was being drawn, and how to ask for less', () => {
    expect(failureText({ code: 'timed-out', limitMs: 20_000 }, 'render')).toBe(
      'timed-out: alphaTab did not finish drawing this score within 20 seconds, so there is no result. Draw fewer bars or fewer tracks with startBar, barCount and tracks, and call the tool again.',
    );
    expect(failureText({ code: 'engine-exited' }, 'render')).toBe(
      'engine-exited: the process that runs alphaTab stopped while it drew this score, most likely at its memory limit of 512 MB, so there is no result. Draw fewer bars or fewer tracks with startBar, barCount and tracks, and call the tool again.',
    );
  });

  it('a request the engine could not answer: the code and what the engine said', () => {
    expect(failureText({ code: 'invalid-arguments', message: 'The score has 2 tracks, but track 5 was asked for.' })).toBe('invalid-arguments: The score has 2 tracks, but track 5 was asked for.');
    expect(failureText({ code: 'render-failed', message: 'No image could be made.' })).toBe('render-failed: No image could be made.');
  });
});

describe('the texts a model reads before it calls a tool', () => {
  it('groups the digits of a number', () => {
    expect(grouped(100_000)).toBe('100,000');
    expect(grouped(999)).toBe('999');
    expect(grouped(1_000_000_003)).toBe('1,000,000,003');
  });

  it('the description of alphatex_validate is the one of the specification, with the limits of the server', () => {
    expect(validateDescription).toBe(
      'Check an alphaTex score. Call it after you write or change a score, and again after every fix, until it says VALID. It returns each error and warning with its position, the marked source line and how to fix it. Errors can hide other errors, so the report says which checks did not run, and what to do next. Limits: 100,000 characters, 50,000 beats after expanding *n (a chord counts once for each note), 20,000 bar-and-track cells (the bars of the longest track times the voices of all staves).',
    );
  });

  it('the description of alphatex_render is the one of the specification', () => {
    expect(renderDescription).toBe(
      'Draw an alphaTex score as PNG images. Call it when alphatex_validate says VALID, to show the result, or to look at a bar that validation complains about. Choose with tracks, startBar and barCount. A long score comes in parts: the text says which bars are shown and which startBar continues. If alphaTab cannot parse the score, you get an error with the validation report and no image. Limits as for alphatex_validate.',
    );
  });

  it('the description of alphatex_reference is the one of the specification, with the alphaTab version, the guides and the cap of the server', () => {
    expect(referenceDescription).toBe(
      'Look up alphaTex syntax (alphaTab 1.9.0). Call it with no arguments before you write your first score: you get the basics and the list of topics. Pass topics to read about tags and properties (\\ts, tu) or the guides (basics, durations, percussion, instruments, examples), for example the topics a validation problem names under "see". Pass search to find a construct by a word. One call returns at most 25,000 characters.',
    );
  });
});
