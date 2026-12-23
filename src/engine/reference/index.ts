/**
 * alphaTab's reference data as entries. Its words are taken over as they are; only blank lines and
 * indentation go. Its examples are never changed: the checker says of each what it is, and an
 * example that alphaTab itself rejects is not taken over at all.
 */
import type { AlphaTexExample, ParameterDefinition, ParameterValueDefinition, SignatureDefinition } from '@coderline/alphatab-language-server';
import type { Example, ExampleStatus, ProblemId, ReferenceEntry, ValidationReport } from '../../shapes.js';
import { check } from '../check/check.js';
import { documented, type Documented } from './load.js';
import { signatureLine } from './signatures.js';

/** Says what an example is, or nothing when it must not be served. */
export type StatusOf = (alphatex: string) => ExampleStatus | undefined;

function distinctIds(problems: readonly { readonly id: ProblemId }[]): ProblemId[] {
  return [...new Set(problems.map((problem) => problem.id))];
}

/** What a report says about an example: nothing when alphaTab rejected the text, since then our own rules did not run. */
export function exampleStatus(report: ValidationReport): ExampleStatus | undefined {
  if (report.stage !== 'parsed') return undefined;
  const warnings = distinctIds(report.warnings);
  return report.valid ? { kind: 'complete', warnings } : { kind: 'snippet', errors: distinctIds(report.errors), warnings };
}

function checkedStatus(alphatex: string): ExampleStatus | undefined {
  return exampleStatus(check(alphatex));
}

/** The lines of a text of alphaTab without blank lines, indentation and spaces at the end. */
function lines(text: string | undefined): string[] {
  return (text || '')
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line !== '');
}

function sentence(parts: readonly (string | undefined)[]): string {
  return parts.flatMap(lines).join(' ');
}

function valueText(value: ParameterValueDefinition): string {
  const said = sentence([value.shortDescription, value.longDescription, value.deprecated && 'Deprecated: ' + value.deprecated]);
  return said === '' ? value.name : value.name + ' (' + said + ')';
}

/** The values the parser insists on. The values of some parameters only feed the completion of an editor. */
function fixedValues(parameter: ParameterDefinition): ParameterValueDefinition[] {
  return parameter.valuesOnlyForCompletion ? [] : parameter.values || [];
}

function valuesText(values: readonly ParameterValueDefinition[]): string | undefined {
  const [word] = values;
  if (word === undefined) return undefined;
  // A parameter with one fixed word, such as `hide`, is that word: what the word means describes the parameter.
  if (values.length === 1) return undefined;
  return 'Values: ' + [...new Set(values.map(valueText))].join(', ') + '.';
}

function defaultText(parameter: ParameterDefinition): string | undefined {
  return parameter.defaultValue === undefined ? undefined : 'Default: ' + String(parameter.defaultValue) + '.';
}

function parameterLine(parameter: ParameterDefinition): string {
  const values = fixedValues(parameter);
  const [word] = values;
  const fallback = values.length === 1 && word ? word.shortDescription : '';
  const said = sentence([parameter.shortDescription || fallback, parameter.longDescription, defaultText(parameter), valuesText(values)]);
  return '  ' + parameter.name + ': ' + said;
}

function parameterLines(signatures: readonly SignatureDefinition[]): string[] {
  const all = [...new Set(signatures.flatMap((signature) => signature.parameters.map(parameterLine)))];
  return all.length === 0 ? [] : ['Parameters:', ...all];
}

/** What alphaTab says a signature is for, where it says so. */
function purposeLines(name: string, signatures: readonly SignatureDefinition[]): string[] {
  return signatures.flatMap((signature) => (signature.description ? [signatureLine(name, signature) + ': ' + signature.description] : []));
}

function bodyOf({ name, definition }: Documented): string {
  const { longDescription, remarks, signatures } = definition;
  return [...lines(longDescription), ...lines(remarks), ...purposeLines(name, signatures), ...parameterLines(signatures)].join('\n');
}

function textOf(example: AlphaTexExample): string {
  return typeof example === 'string' ? example : example.tex;
}

/** The render options that alphaTab attaches to an example are ignored. */
function examplesOf(examples: AlphaTexExample | AlphaTexExample[], statusOf: StatusOf): Example[] {
  return [examples]
    .flat()
    .map(textOf)
    .filter((alphatex) => alphatex.trim() !== '')
    .flatMap((alphatex) => {
      const status = statusOf(alphatex);
      return status ? [{ alphatex, status }] : [];
    });
}

/** The entries of alphaTab that leave out what a guide of ours has, by name in lower case. */
const guides: ReadonlyMap<string, string> = new Map([
  ['\\articulation', 'percussion'],
  ['\\instrument', 'instruments'],
  ['instrument', 'instruments'],
]);

export function entryOf(item: Documented, statusOf: StatusOf): ReferenceEntry {
  const { kind, parent, name, definition } = item;
  const guide = guides.get(name.toLowerCase());
  return {
    topic: name,
    kind,
    ...(parent === undefined ? {} : { parent }),
    summary: definition.shortDescription,
    signatures: definition.signatures.map((signature) => signatureLine(name, signature)),
    body: bodyOf(item),
    ...(definition.deprecated === undefined ? {} : { deprecated: definition.deprecated }),
    ...(guide === undefined ? {} : { guide }),
    examples: examplesOf(definition.examples, statusOf),
  };
}

/**
 * Every tag and property of alphaTab as an entry, in the order of `documented`.
 * @param statusOf Tests pass their own; by default the checker reads every example.
 */
export function alphaTabEntries(statusOf: StatusOf = checkedStatus): ReferenceEntry[] {
  return documented().map((item) => entryOf(item, statusOf));
}
