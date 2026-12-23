/**
 * Test-only oracle. It hooks private members of one alphaTab importer and records which bar and
 * voice of the score every bar node and every bar tag of the syntax tree really went to.
 * The walk in src/engine/check/walk.ts mirrors that bookkeeping from public data; this is its judge.
 */
import * as alphaTab from '@coderline/alphatab';

type BarNode = alphaTab.importer.alphaTex.AlphaTexBarNode;
type BeatNode = alphaTab.importer.alphaTex.AlphaTexBeatNode;
type MetaDataNode = alphaTab.importer.alphaTex.AlphaTexMetaDataNode;
type Bar = alphaTab.model.Bar;
type Voice = alphaTab.model.Voice;
type Beat = alphaTab.model.Beat;

/** The private members the oracle wraps. When one is gone, alphaTab's internals changed and the walk must be reread. */
interface ImporterInternals {
  _beat?: (voice: Voice, node: BeatNode) => void;
  _barMeta?: (node: BarNode, previousBarCompleted: boolean) => Bar;
  _handler?: { applyBarMetaData?: (importer: unknown, bar: Bar, meta: MetaDataNode) => unknown };
  _state?: { voiceIndex: number };
}

export interface OracleRecord {
  /** False when a private member is missing. A test must then fail, not skip. */
  hooksOk: boolean;
  readonly barNodes: { node: BarNode; bar: Bar; voiceIndex: number }[];
  readonly beatNodes: { node: BeatNode; beats: Beat[] }[];
  readonly tags: { meta: MetaDataNode; bar: Bar }[];
}

function hook(internals: ImporterInternals, record: OracleRecord): void {
  const { _beat: beat, _barMeta: barMeta, _handler: handler } = internals;
  const applyBarMetaData = handler?.applyBarMetaData;
  if (!beat || !barMeta || !handler || !applyBarMetaData || !internals._state) {
    record.hooksOk = false;
    return;
  }
  const hookedHandler: NonNullable<ImporterInternals['_handler']> = Object.create(handler);
  hookedHandler.applyBarMetaData = function (this: unknown, importer, bar, meta) {
    record.tags.push({ meta, bar });
    return applyBarMetaData.call(this, importer, bar, meta);
  };
  internals._handler = hookedHandler;
  internals._barMeta = function (this: ImporterInternals, node, previousBarCompleted) {
    const bar = barMeta.call(this, node, previousBarCompleted);
    record.barNodes.push({ node, bar, voiceIndex: this._state?.voiceIndex ?? -1 });
    return bar;
  };
  internals._beat = function (this: ImporterInternals, voice, node) {
    const before = voice.beats.length;
    beat.call(this, voice, node);
    record.beatNodes.push({ node, beats: voice.beats.slice(before) });
  };
}

export function parseWithOracle(alphatex: string) {
  const importer = new alphaTab.importer.AlphaTexImporter();
  importer.initFromString(alphatex, new alphaTab.Settings());
  const record: OracleRecord = { hooksOk: true, barNodes: [], beatNodes: [], tags: [] };
  hook(importer as unknown as ImporterInternals, record);
  let score: alphaTab.model.Score | null = null;
  try {
    score = importer.readScore();
  } catch {
    // Not every random text is a score. The caller sees null.
  }
  return { score, tree: importer.scoreNode, record };
}
