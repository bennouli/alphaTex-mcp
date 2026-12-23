import type { Client } from '@modelcontextprotocol/client';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ValidationReport, ValidationReportOutput } from '#dist/shapes.js';
import { closingOf } from '#dist/tools/closing.js';
import { callValidate, closingTimeMs, connect, goodScore, goodText, promptlyMs, validate } from './support/server.js';

/** Holds the structured content against the shape of the specification, where an unknown field fails too: a report and its closing sentences. */
function reportOf(structured: unknown): ValidationReport {
  const report = ValidationReport.parse(structured);
  expect({ ...report, ...closingOf(report) }).toEqual(structured);
  return report;
}

describe('the alphatex server over stdio', () => {
  let client: Client;

  beforeAll(async () => {
    client = await connect();
  });

  afterAll(async () => {
    await client.close();
  });

  it('is named alphatex and offers three tools, alphatex_validate first', async () => {
    expect(client.getServerVersion()?.name).toBe('alphatex');
    const { tools } = await client.listTools();
    expect(tools.map((tool) => tool.name)).toEqual(['alphatex_validate', 'alphatex_render', 'alphatex_reference']);
  });

  it('describes the tool as the specification does: when to call it, what comes back, and the limits', async () => {
    const { tools } = await client.listTools();
    expect(tools[0]?.description).toBe(
      'Check an alphaTex score. Call it after you write or change a score, and again after every fix, until it says VALID. It returns each error and warning with its position, the marked source line and how to fix it. Errors can hide other errors, so the report says which checks did not run, and what to do next. Limits: 100,000 characters, 50,000 beats after expanding *n (a chord counts once for each note), 20,000 bar-and-track cells (the bars of the longest track times the voices of all staves).',
    );
  });

  it('declares the tool as read-only, with one required text and with the shape of what it returns', async () => {
    const { tools } = await client.listTools();
    const [tool] = tools;
    expect(tool?.annotations).toMatchObject({ readOnlyHint: true });
    expect(tool?.inputSchema).toMatchObject({ type: 'object', required: ['alphatex'], properties: { alphatex: { type: 'string' } } });
    expect(tool?.inputSchema.properties?.alphatex).not.toHaveProperty('maxLength');
    expect(tool?.outputSchema).toMatchObject({ type: 'object' });
    expect(Object.keys(tool?.outputSchema?.properties ?? {}).sort()).toEqual(['checks', 'coverage', 'errorCount', 'errors', 'firstSyntaxError', 'nextStep', 'stage', 'summary', 'valid', 'warningCount', 'warnings']);
  });

  it('a valid score: the verdict, the summary, that all checks ran, and the next step; the same as structured content', async () => {
    const answer = await validate(client, goodScore);
    expect(answer).toMatchObject({ isError: false, text: goodText });
    expect(reportOf(answer.structured)).toEqual({
      stage: 'parsed',
      valid: true,
      errors: [],
      warnings: [],
      errorCount: 0,
      warningCount: 0,
      checks: { values: 'whole-text', signatureConflicts: 'whole-text', signatureApplied: 'ran', barLengths: 'ran', wholeScore: 'ran' },
      summary: { tracks: [''], bars: 1, timeSignatures: [{ fromBar: 1, signature: '4/4' }] },
    });
  });

  it('the worked example of the specification: the text and the structured content, both as written there', async () => {
    const alphatex = '\\title "Riff"\n\\track "Guitar"\n\\ts (4 4)\n3.3.4 5.3.4 7.3.4 |\n:8 3.3 5.3 7.3 5.3 3.3 5.3 7.3 5.3 |';
    const answer = await validate(client, alphatex);
    expect(answer.isError).toBe(false);
    expect(answer.text).toBe(
      [
        'INVALID: 1 error, 0 warnings. 1 track (Guitar), 2 bars, 4/4.',
        '',
        'error bar-too-short at line 4, column 1 (track 1, staff 1, bar 1, voice 1)',
        '  The notes and rests add up to 3/4, but the bar is 4/4. Add 1/4, for example the rest r.4.',
        '  If this bar is meant as a pickup, write \\ac at its start.',
        '  4 | 3.3.4 5.3.4 7.3.4 |',
        '    | ^^^^^^^^^^^^^^^^^',
        '  see: durations, \\ac',
        '',
        'All checks ran. Fix the error and call alphatex_validate again.',
      ].join('\n'),
    );
    expect(reportOf(answer.structured)).toEqual({
      stage: 'parsed',
      valid: false,
      errorCount: 1,
      warningCount: 0,
      errors: [
        {
          id: 'bar-too-short',
          severity: 'error',
          message: 'The notes and rests add up to 3/4, but the bar is 4/4. Add 1/4, for example the rest r.4. If this bar is meant as a pickup, write \\ac at its start.',
          where: { track: 1, staff: 1, bar: 1, voice: 1 },
          position: { start: { line: 4, col: 1, offset: 40 }, end: { line: 4, col: 18, offset: 57 } },
          excerpt: '  4 | 3.3.4 5.3.4 7.3.4 |\n    | ^^^^^^^^^^^^^^^^^',
          see: ['durations', '\\ac'],
        },
      ],
      warnings: [],
      summary: { tracks: ['Guitar'], bars: 2, timeSignatures: [{ fromBar: 1, signature: '4/4' }] },
      checks: { values: 'whole-text', signatureConflicts: 'whole-text', signatureApplied: 'ran', barLengths: 'ran', wholeScore: 'ran' },
    });
  });

  it('a score with a syntax error: our message with the marked line, and the checks that did not run by name', async () => {
    const alphatex = '\\title "Riff"\n:4 3.3 4.3 5.3 6.3 |\n:4 3.3, 4.3 5.3 6.3 |\n:4 31.3 4.3 5.3 |';
    const answer = await validate(client, alphatex);
    expect(answer.isError).toBe(false);
    expect(answer.text).toBe(
      [
        'INVALID: 1 error, 0 warnings. No summary: alphaTab could not read the score.',
        '',
        'error AT202 at line 3, column 6',
        '  alphaTex separates notes and values with spaces, not with commas. Write a space in place',
        '  of every comma.',
        '  3 | :4 3.3, 4.3 5.3 6.3 |',
        '    |      ^^',
        '  see: basics',
        '',
        'Not checked yet: bar lengths, time signatures, whole-score rules. Value rules cover only the text before line 3, column 6. alphaTab stops at some syntax errors, so later errors may still be hidden. Fix the error above and call alphatex_validate again.',
      ].join('\n'),
    );
    const report = reportOf(answer.structured);
    expect(report).toMatchObject({
      stage: 'syntax-error',
      valid: false,
      summary: null,
      firstSyntaxError: { line: 3, col: 6, offset: 40 },
      checks: { values: 'before-first-error', signatureConflicts: 'before-first-error', signatureApplied: 'not-run', barLengths: 'not-run', wholeScore: 'not-run' },
    });
    expect(report.errors[0]).toMatchObject({ id: 'AT202', original: "Unexpected 'Ident' token. Expected one of following: Number" });
  });

  it('a client that shows the model only the structured content: it says what was not checked, why, and what to do next', async () => {
    const closing = async (alphatex: string) => {
      const { coverage, nextStep } = (await validate(client, alphatex)).structured as { coverage: string; nextStep: string };
      return [coverage, nextStep];
    };
    expect(await closing(goodScore)).toEqual(['All checks ran.', 'Next: call alphatex_render to see the score.']);
    expect(await closing('3.3.4*3 |')).toEqual(['All checks ran.', 'Fix the error and call alphatex_validate again.']);
    expect(await closing(':4 3.3, 4.3 |')).toEqual([
      'Not checked yet: bar lengths, time signatures, whole-score rules. Value rules cover only the text before line 1, column 6. alphaTab stops at some syntax errors, so later errors may still be hidden.',
      'Fix the error above and call alphatex_validate again.',
    ]);
    expect(await closing('\\track "A" \\ts (3 4) 3.3.4*3 | \\track "B" \\ts (4 4) 3.3.4*4 |')).toEqual([
      'Not checked yet: the lengths of bar 1, because an error above leaves their time signature open. All other checks ran.',
      'Fix the error above and call alphatex_validate again.',
    ]);
  });

  it("a warning on a valid score, with alphaTab's own text", async () => {
    const answer = await validate(client, '3.3.4*4{v} |');
    expect(answer.text).toBe(
      [
        'VALID: 0 errors, 1 warning. 1 track (unnamed), 1 bar, 4/4.',
        '',
        'warning AT304 at line 1, column 6',
        '  The beat multiplier should be specified after the beat effects.',
        '  1 | 3.3.4*4{v} |',
        '    |      ^^',
        '  see: basics',
        '',
        'All checks ran.',
        'Next: call alphatex_render to see the score.',
      ].join('\n'),
    );
    expect(reportOf(answer.structured)).toMatchObject({ valid: true, warningCount: 1 });
  });

  it('a problem without a position, and a text that was not read', async () => {
    const empty = await validate(client, '');
    expect(empty.text).toMatch(/^INVALID: 1 error, 0 warnings\. 1 track \(unnamed\), 1 bar, 4\/4\.\n\nerror no-notes\n  The score has no note and no rest/);
    const marked = await validate(client, String.fromCharCode(0xfeff) + goodScore);
    expect(marked.text).toMatch(/^INVALID: 1 error, 0 warnings\. No summary: alphaTab could not read the score\.\n\nerror byte-order-mark at line 1, column 1\n/);
    expect(marked.text).toMatch(/\nNot checked yet: bar lengths, time signatures, whole-score rules, value rules\. The text was not read at all\. Fix the error above and call alphatex_validate again\.$/);
    expect(reportOf(marked.structured).stage).toBe('not-read');
  });

  it('more problems than a report lists: 25 are listed and the rest is counted', async () => {
    const answer = await validate(client, '3.3.4*3 | '.repeat(30) + ':4 31.3 3.3 3.3 3.3 | '.repeat(3));
    expect(answer.text).toMatch(/^INVALID: 30 errors, 3 warnings\. 1 track \(unnamed\), 33 bars, 4\/4\.\n/);
    expect(answer.text.match(/^error bar-too-short /gm)).toHaveLength(25);
    expect(answer.text).toContain('\n\n... and 8 more problems (5 errors, 3 warnings) are not listed.\n\nAll checks ran. Fix the errors and call alphatex_validate again.');
    const report = reportOf(answer.structured);
    expect([report.errors.length, report.warnings.length, report.errorCount, report.warningCount]).toEqual([25, 0, 30, 3]);
  });

  it('a text over a limit: a tool error that names the limit and the measured value, without structured content', async () => {
    expect(await validate(client, '3.3.4*1000000003 |')).toEqual({
      isError: true,
      text: 'too-many-beats: the *n multipliers add up to 1,000,000,003 beats, where a chord counts once for each of its notes and an effect counts too; the limit is 50,000. Use smaller multipliers.',
      structured: undefined,
    });
    expect(await validate(client, ' '.repeat(100_001))).toEqual({
      isError: true,
      text: 'input-too-long: the text has 100,001 characters; the limit is 100,000. Shorten the score, or validate it in parts.',
      structured: undefined,
    });
    expect(await validate(client, '|'.repeat(20_001))).toEqual({
      isError: true,
      text: 'too-many-bar-cells: the text has 20,001 bar-and-track cells (the bars of its longest track, times the voices of all staves of all tracks); the limit is 20,000. Write fewer bars or fewer tracks, or validate the score in parts.',
      structured: undefined,
    });
    expect((await validate(client, goodScore)).text).toBe(goodText);
  });

  it('a text exactly at the limits is checked', async () => {
    expect((await validate(client, '3.3.4*4 |' + ' '.repeat(99_991))).text).toBe(goodText);
  });

  it('arguments of the wrong shape: a tool error, and the server goes on', async () => {
    const missing = await callValidate(client, {});
    expect(missing).toMatchObject({ isError: true, structured: undefined });
    expect(missing.text).toMatch(/^Input validation error: Invalid arguments for tool alphatex_validate: /);
    expect((await callValidate(client, { alphatex: 42 })).isError).toBe(true);
    expect((await validate(client, goodScore)).text).toBe(goodText);
  });

  it('every answer about a score has structured content of the declared shape, whatever the stage', async () => {
    const scores = [goodScore, ':4 3.3, 4.3 |', ':4 H4 C4 |', ':4 12 14 15', String.fromCharCode(0xfeff), '', '\\ts 4\n3.3.4*4 |', ':4 (3.3 4.4 5.3 | 3.3 4.3 |'];
    const stages = new Set<string>();
    for (const alphatex of scores) {
      const answer = await validate(client, alphatex);
      expect(answer.isError, alphatex).toBe(false);
      expect(ValidationReportOutput.parse(answer.structured), alphatex).toEqual(answer.structured);
      stages.add(reportOf(answer.structured).stage);
    }
    expect([...stages].sort()).toEqual(['exception', 'not-read', 'parsed', 'semantic-error', 'syntax-error']);
  });
});

it('also serves a client that negotiates the 2026-07-28 protocol: the same text, the report unwrapped, and it leaves on its own', async () => {
  const client = await connect({}, { versionNegotiation: { mode: 'auto' } });
  expect(client.getNegotiatedProtocolVersion()).toBe('2026-07-28');
  const { tools } = await client.listTools();
  expect(tools[0]?.outputSchema).toMatchObject({ type: 'object' });
  const answer = await validate(client, goodScore);
  expect(answer).toMatchObject({ isError: false, text: goodText });
  expect(reportOf(answer.structured)).toMatchObject({ stage: 'parsed', valid: true });
  expect(await closingTimeMs(client)).toBeLessThan(promptlyMs);
});
