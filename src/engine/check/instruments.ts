/** The instrument names alphaTab knows, and the names nearest to one it does not know. */
import * as alphaTab from '@coderline/alphatab';
import { MAX_INSTRUMENT_NUMBER, MAX_INSTRUMENT_SUGGESTIONS } from '../../limits.js';
import { nearestNames } from '../nearest.js';

const PROGRAMS = MAX_INSTRUMENT_NUMBER + 1;

/** What alphaTab does to a name before it looks it up: lower case, U+0020 removed. Nothing else. */
export function normaliseInstrument(name: string): string {
  return name.toLowerCase().replaceAll(' ', '');
}

/**
 * The name alphaTab's exporter writes for a program number. alphaTab does not export its list of
 * names, and the value list of its reference data holds a name that does not resolve.
 */
function exportedName(program: number): string | undefined {
  const settings = new alphaTab.Settings();
  const importer = new alphaTab.importer.AlphaTexImporter();
  importer.initFromString(`\\track "T" { instrument ${program} }\nC4.1 |`, settings);
  const exported = new alphaTab.exporter.AlphaTexExporter().exportToString(importer.readScore(), settings);
  return /\binstrument\s+"?(?<name>[^"\s}]+)/.exec(exported)?.groups?.['name'];
}

/** A program that the exporter writes as a number has no name. */
function isName(name: string | undefined): name is string {
  return name !== undefined && !/^\d+$/.test(name);
}

/** The names of programs 0 to 127 in that order. Throws when they are not 128 different names. */
export function collectInstrumentNames(nameOf: (program: number) => string | undefined): ReadonlySet<string> {
  const written = Array.from({ length: PROGRAMS }, (_, program) => nameOf(program));
  const names = new Set(written.filter(isName).map(normaliseInstrument));
  if (names.size !== PROGRAMS) {
    throw new Error(`alphaTab's instrument names could not be read: found ${names.size} names instead of ${PROGRAMS}.`);
  }
  return names;
}

let names: ReadonlySet<string> | undefined;

/** alphaTab's 128 instrument names as it compares them, in the order of their program numbers. Read once. */
export function instrumentNames(): ReadonlySet<string> {
  names ??= collectInstrumentNames(exportedName);
  return names;
}

/**
 * Up to five valid names for a name alphaTab does not know. Names that contain the written name
 * come first, then names within one typing error per three full letters. A name that speaks of drums
 * gets `percussion` first.
 */
export function nearestInstruments(written: string, known: Iterable<string>): string[] {
  const query = normaliseInstrument(written);
  const near = nearestNames(query, known);
  const all = query.includes('drum') ? ['percussion', ...near] : near;
  return all.slice(0, MAX_INSTRUMENT_SUGGESTIONS);
}
