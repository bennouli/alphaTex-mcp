/** The texts a model reads before it calls a tool. The numbers in them come from the limits. */
import { ALPHATAB_VERSION, MAX_BAR_CELLS, MAX_BEATS, MAX_REFERENCE_LENGTH, MAX_TEXT_LENGTH } from './limits.js';
import { guideTopics } from './shapes.js';

/** 100000 as "100,000". */
export function grouped(count: number): string {
  return count.toLocaleString('en-US');
}

/** A character's code as "U+65E5". */
export function codePointName(character: string): string {
  // The callers pass one character, which always has a code point.
  const code = character.codePointAt(0) as number;
  return 'U+' + code.toString(16).toUpperCase().padStart(4, '0');
}

/** What a client tells the model about the server as a whole, before any call. */
export const instructions =
  'Before you write alphaTex, call alphatex_reference with no arguments and read the basics. ' +
  'After you write or change a score, call alphatex_validate and fix what it reports until the score is valid. ' +
  'Then call alphatex_render to show the result.';

/** The message of the prompt write_score. */
export function writeScoreText(request: string): string {
  return [
    'Write an alphaTex score for this request: ' + request,
    '',
    '1. Call alphatex_reference with no arguments and read the basics. Look up every construct you are unsure of.',
    '2. Write the complete score.',
    '3. Call alphatex_validate. Fix every error and validate again until it says VALID. Read the warnings and fix those that are mistakes.',
    '4. Call alphatex_render and check that the image shows what was asked for.',
    '5. Answer with the final alphaTex in one fenced block.',
  ].join('\n');
}

export const validateDescription =
  'Check an alphaTex score. Call it after you write or change a score, and again after every fix, until it says VALID. ' +
  'It returns each error and warning with its position, the marked source line and how to fix it. ' +
  'Errors can hide other errors, so the report says which checks did not run, and what to do next. Limits: ' +
  grouped(MAX_TEXT_LENGTH) +
  ' characters, ' +
  grouped(MAX_BEATS) +
  ' beats after expanding *n (a chord counts once for each note), ' +
  grouped(MAX_BAR_CELLS) +
  ' bar-and-track cells (the bars of the longest track times the voices of all staves).';

export const referenceDescription =
  'Look up alphaTex syntax (alphaTab ' +
  ALPHATAB_VERSION +
  '). Call it with no arguments before you write your first score: you get the basics and the list of topics. ' +
  'Pass topics to read about tags and properties (\\ts, tu) or the guides (' +
  guideTopics.join(', ') +
  '), for example the topics a validation problem names under "see". ' +
  'Pass search to find a construct by a word. One call returns at most ' +
  grouped(MAX_REFERENCE_LENGTH) +
  ' characters.';

export const renderDescription =
  'Draw an alphaTex score as PNG images. Call it when alphatex_validate says VALID, to show the result, or to look at a bar that validation complains about. ' +
  'Choose with tracks, startBar and barCount. A long score comes in parts: the text says which bars are shown and which startBar continues. ' +
  'If alphaTab cannot parse the score, you get an error with the validation report and no image. Limits as for alphatex_validate.';
