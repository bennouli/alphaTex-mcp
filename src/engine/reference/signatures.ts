/**
 * A signature of alphaTab's reference data as one line of text, such as
 * `\ts (numerator:number denominator:number)`. alphaTab's own error messages print signatures
 * without the names and without the mark for an optional parameter.
 */

/** The parts of a parameter of the reference data that a line shows. The numbers are alphaTab's enums. */
export interface Parameter {
  readonly name: string;
  /** AlphaTexNodeType: one kind of value, or several. */
  readonly type: number | readonly number[];
  /** ArgumentListParseTypesMode. */
  readonly parseMode: number;
  readonly values?: readonly { readonly name: string }[];
  readonly valuesOnlyForCompletion?: boolean;
}

export interface Signature {
  readonly parameters: readonly Parameter[];
}

/** alphaTab's AlphaTexNodeType for the three kinds of value an argument can be. */
const typeNames: ReadonlyMap<number, string> = new Map([
  [100, 'name'],
  [106, 'number'],
  [107, 'string'],
]);

/** alphaTab's ArgumentListParseTypesMode: Optional and OptionalAsFloat. */
const optionalModes: ReadonlySet<number> = new Set([1, 3]);
/** RequiredAsValueList and ValueListWithoutParenthesis. */
const listModes: ReadonlySet<number> = new Set([4, 5]);

/** A list of allowed values is written whole up to this length. */
const MAX_VALUES = 8;
/** Of a longer list this many are written, and three dots. */
const SHOWN_VALUES = 6;

function typeName(type: number): string {
  return typeNames.get(type) || 'type ' + type;
}

function typeOf(parameter: Parameter): string {
  return [parameter.type].flat().map(typeName).join('|');
}

/** The values the parser insists on. The values of some parameters only feed the completion of an editor. */
function fixedValues(parameter: Parameter): string[] {
  return parameter.valuesOnlyForCompletion ? [] : (parameter.values || []).map((value) => value.name);
}

function valueList(values: readonly string[]): string {
  return values.length > MAX_VALUES ? values.slice(0, SHOWN_VALUES).join('|') + '|...' : values.join('|');
}

function parameterText(parameter: Parameter): string {
  const mark = optionalModes.has(parameter.parseMode) ? '?' : '';
  const values = fixedValues(parameter);
  const [word] = values;
  // A parameter with one fixed word, such as `common` or `hide`, is that word.
  if (word !== undefined && values.length === 1) return word + mark;
  const kind = word === undefined ? typeOf(parameter) : valueList(values);
  return parameter.name + mark + ':' + kind + (listModes.has(parameter.parseMode) ? '...' : '');
}

/**
 * @param name The tag with its backslash, or the property.
 */
export function signatureLine(name: string, signature: Signature): string {
  if (signature.parameters.length === 0) return name;
  return name + ' (' + signature.parameters.map(parameterText).join(' ') + ')';
}

/** What a message needs to know about a tag or a property that takes arguments. */
export interface SignatureEntry {
  /** The reference topic: a tag with its backslash, a property without. */
  readonly topic: string;
  /** One line per signature. */
  readonly forms: string[];
  /** The number of parameters of each signature, in the same order. alphaTab's own list has the same shape. */
  readonly shape: number[];
}

export function signatureEntry(name: string, signatures: readonly Signature[]): SignatureEntry {
  return {
    topic: name,
    forms: signatures.map((signature) => signatureLine(name, signature)),
    shape: signatures.map((signature) => signature.parameters.length),
  };
}
