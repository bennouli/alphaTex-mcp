/**
 * Works out, for every bar node and every tag of the syntax tree, which track, staff, bar and voice
 * alphaTab puts it in. The tree is a flat list of bar nodes; tracks, staves and voices exist only as
 * tags inside them.
 *
 * This mirrors private bookkeeping of alphaTab 1.9.0's AlphaTexImporter (_bars, _barMeta, _getBar,
 * startNewTrack, startNewStaff, startNewVoice), from public data only. It is tied to the pinned
 * version: tests/walk.test.ts and `npm run test:oracle` compare it with the importer itself, and
 * verify-walk.ts guards it at run time. All numbers in here count from 0, as alphaTab's do.
 */
import { tagNames } from '../reference/load.js';
import { argumentsOf, beatCount, isText, tagName, type BarNode, type MetaDataNode, type ScoreNode } from './tree.js';

export interface WalkVoice {
  /** Beats of the score the walk expects in this voice. */
  beats: number;
}
export interface WalkBar {
  readonly index: number;
  readonly track: number;
  readonly staff: number;
  readonly voices: WalkVoice[];
}
export interface WalkStaff {
  readonly index: number;
  readonly track: number;
  readonly bars: WalkBar[];
}
export interface WalkTrack {
  readonly index: number;
  readonly staves: WalkStaff[];
}

/** One bar node of the tree, and the voice of the score its beats go to. */
export interface PlacedBar {
  readonly node: BarNode;
  /** Its place in the tree's list of bar nodes. */
  readonly treeIndex: number;
  readonly track: number;
  readonly staff: number;
  readonly bar: number;
  readonly voice: number;
  readonly beats: number;
}

export type TagKind = 'structural' | 'score' | 'staff' | 'bar';

/** One tag of the tree. Only a bar tag has a bar. A tag alphaTab does not know has no kind. */
export interface PlacedTag {
  readonly meta: MetaDataNode;
  readonly tag: string;
  readonly kind: TagKind | undefined;
  readonly track: number;
  readonly staff: number;
  readonly bar: number | null;
}

export interface Walk {
  readonly bars: PlacedBar[];
  readonly tags: PlacedTag[];
  readonly tracks: WalkTrack[];
  masterBars: number;
  /** Places where alphaTab itself fails. A walk with problems matches no score. */
  readonly problems: string[];
}

const tagKinds = new Map<string, TagKind>([
  ...tagNames.bar.map((tag) => [tag, 'bar'] as const),
  ...tagNames.staff.map((tag) => [tag, 'staff'] as const),
  ...tagNames.score.map((tag) => [tag, 'score'] as const),
  ...tagNames.structural.map((tag) => [tag, 'structural'] as const),
]);

/** Where the importer stands between two bar nodes. */
interface State {
  readonly walk: Walk;
  track: WalkTrack;
  /** The first staff of the current track. */
  firstStaff: WalkStaff;
  staff: WalkStaff;
  barIndex: number;
  voiceIndex: number;
  ignoredInitialVoice: boolean;
  ignoredInitialStaff: boolean;
  ignoredInitialTrack: boolean;
  /** `\voiceMode barWise`: voices are written bar by bar. The default writes one voice after the other. */
  barWise: boolean;
  completedABar: boolean;
}

/** What the tags of one bar node have done so far. */
interface Pending {
  /** Bar tags read before the score has its first bar. alphaTab holds them back until that bar exists. */
  initialTags: MetaDataNode[] | undefined;
  previousStaff: WalkStaff;
  hadNewTrack: boolean;
  hadNewStaff: boolean;
  hadNewVoice: boolean;
  applyInitialToPrevious: boolean;
  bar: WalkBar | undefined;
}

function addStaff(track: WalkTrack): WalkStaff {
  const staff: WalkStaff = { index: track.staves.length, track: track.index, bars: [] };
  track.staves.push(staff);
  return staff;
}

function addTrack(walk: Walk): { track: WalkTrack; firstStaff: WalkStaff } {
  const track: WalkTrack = { index: walk.tracks.length, staves: [] };
  walk.tracks.push(track);
  return { track, firstStaff: addStaff(track) };
}

function addBar(walk: Walk, staff: WalkStaff, voices: number): WalkBar {
  const bar: WalkBar = {
    index: staff.bars.length,
    track: staff.track,
    staff: staff.index,
    voices: Array.from({ length: voices }, () => ({ beats: 0 })),
  };
  staff.bars.push(bar);
  if (staff.bars.length > walk.masterBars) walk.masterBars++;
  return bar;
}

function beginStaff(state: State, staff: WalkStaff): void {
  state.staff = staff;
  state.barIndex = 0;
  state.voiceIndex = 0;
}

/** The bar the importer stands in. It is created when the staff does not have it yet. */
function currentBar(state: State): WalkBar {
  const { staff } = state;
  const existing = staff.bars[state.barIndex];
  if (existing) return existing;
  const first = staff.bars[0];
  const bar = addBar(state.walk, staff, first ? first.voices.length : state.voiceIndex + 1);
  state.barIndex = bar.index;
  return bar;
}

/** The first `\track` of a text names the track that exists from the start. */
function startTrack(state: State): void {
  state.ignoredInitialVoice = false;
  state.ignoredInitialStaff = false;
  if (!state.ignoredInitialTrack && state.walk.masterBars === 0) {
    state.ignoredInitialTrack = true;
    return;
  }
  const { track, firstStaff } = addTrack(state.walk);
  state.track = track;
  state.firstStaff = firstStaff;
  beginStaff(state, firstStaff);
}

/** The first `\staff` of a track names the staff that exists from the start. */
function startStaff(state: State): void {
  state.ignoredInitialVoice = false;
  if (!state.ignoredInitialStaff && state.firstStaff.bars.length === 0) {
    state.ignoredInitialStaff = true;
    return;
  }
  beginStaff(state, addStaff(state.track));
}

/**
 * Whether the first `\voice` of a staff names the voice that exists from the start. In the default
 * voice mode alphaTab asks whether the staff's first bar is empty, which it only works out after
 * the import. So during the import every bar counts as empty, and the tag is ignored whenever the
 * staff has exactly one bar.
 */
function firstVoiceTagIsIgnored(state: State): boolean {
  const { bars } = state.staff;
  if (bars.length === 0) return true;
  if (!state.barWise) return bars.length === 1;
  const current = bars[state.barIndex];
  return !current || current.voices[0]?.beats === 0;
}

function startVoice(state: State): void {
  if (state.voiceIndex === 0 && !state.ignoredInitialVoice && firstVoiceTagIsIgnored(state)) {
    state.ignoredInitialVoice = true;
    return;
  }
  state.voiceIndex++;
  if (!state.barWise) state.barIndex = 0;
  for (const bar of state.staff.bars) while (bar.voices.length <= state.voiceIndex) bar.voices.push({ beats: 0 });
}

function voiceModeAfter(meta: MetaDataNode, barWise: boolean): boolean {
  const [first] = argumentsOf(meta);
  const mode = isText(first) ? first.text.toLowerCase() : '';
  if (mode === 'barwise') return true;
  return mode === 'staffwise' ? false : barWise;
}

function applyBarTag(state: State, bar: WalkBar, meta: MetaDataNode): void {
  const tag = tagName(meta);
  state.walk.tags.push({ meta, tag, kind: 'bar', track: bar.track, staff: bar.staff, bar: bar.index });
  if (tag === 'voicemode') state.barWise = voiceModeAfter(meta, state.barWise);
}

function forgetInitialTags(pending: Pending): void {
  if (!pending.initialTags) return;
  // The tags are placed, so what the track and staff tags noted for them is not read again.
  pending.initialTags = undefined;
  pending.hadNewVoice = false;
}

/** The bar this bar node writes into. A bar tag asks for it first, which is why a tag in mid-bar opens a new bar. */
function barOf(state: State, pending: Pending): WalkBar {
  if (pending.bar) return pending.bar;
  if (!pending.hadNewVoice && !state.completedABar) state.barIndex++;
  const bar = currentBar(state);
  for (const meta of pending.initialTags || []) applyBarTag(state, bar, meta);
  forgetInitialTags(pending);
  pending.bar = bar;
  return bar;
}

function trackTag(state: State, pending: Pending): void {
  startTrack(state);
  if (pending.hadNewStaff || pending.hadNewTrack) pending.applyInitialToPrevious = true;
  else {
    pending.hadNewTrack = true;
    pending.previousStaff = state.staff;
  }
  pending.bar = undefined;
}

function staffTag(state: State, pending: Pending): void {
  startStaff(state);
  if (pending.hadNewStaff) pending.applyInitialToPrevious = true;
  else {
    pending.hadNewStaff = true;
    pending.previousStaff = state.staff;
  }
  pending.bar = undefined;
}

function voiceTag(state: State, pending: Pending): void {
  startVoice(state);
  pending.hadNewVoice = true;
}

/** Bar tags written before the very first bar, followed by two track or staff tags, go to a bar of the staff before. */
function applyInitialTagsToPreviousStaff(state: State, pending: Pending): void {
  if (!pending.initialTags || !pending.applyInitialToPrevious) return;
  // The staff before has no bar yet: tags are only held back while the whole score has none.
  const bar = addBar(state.walk, pending.previousStaff, 1);
  for (const meta of pending.initialTags) applyBarTag(state, bar, meta);
  forgetInitialTags(pending);
}

function structuralTag(state: State, pending: Pending, meta: MetaDataNode, tag: string): void {
  if (tag === 'track') trackTag(state, pending);
  else if (tag === 'staff') staffTag(state, pending);
  else voiceTag(state, pending);
  // Listed before the bar tags it releases next, in the order of the text.
  state.walk.tags.push({ meta, tag, kind: 'structural', track: state.track.index, staff: state.staff.index, bar: null });
  applyInitialTagsToPreviousStaff(state, pending);
}

function barTag(state: State, pending: Pending, meta: MetaDataNode): void {
  if (pending.initialTags) pending.initialTags.push(meta);
  else applyBarTag(state, barOf(state, pending), meta);
}

function placeTag(state: State, pending: Pending, meta: MetaDataNode): void {
  const tag = tagName(meta);
  const kind = tagKinds.get(tag);
  if (kind === 'structural') structuralTag(state, pending, meta, tag);
  else if (kind === 'bar') barTag(state, pending, meta);
  else state.walk.tags.push({ meta, tag, kind, track: state.track.index, staff: state.staff.index, bar: null });
}

/** The voice the beats of this bar node go to. Where it is missing, alphaTab itself fails with a TypeError. */
function voiceOf(state: State, bar: WalkBar, treeIndex: number): WalkVoice {
  const existing = bar.voices[state.voiceIndex];
  if (existing) return existing;
  state.walk.problems.push(`alphaTab fails here: bar node ${treeIndex + 1} writes into a voice its bar does not have.`);
  while (bar.voices.length < state.voiceIndex) bar.voices.push({ beats: 0 });
  const added: WalkVoice = { beats: 0 };
  bar.voices.push(added);
  return added;
}

/** In the default voice mode every bar node ends its bar. With barWise only a bar line does. */
function finishBar(state: State, node: BarNode): void {
  if (state.barWise && !node.pipe) return;
  state.barIndex++;
  state.completedABar = true;
  if (!state.barWise) return;
  state.voiceIndex = 0;
  state.ignoredInitialVoice = false;
}

function placeBarNode(state: State, node: BarNode, treeIndex: number): void {
  const pending: Pending = {
    initialTags: state.walk.masterBars > 0 ? undefined : [],
    previousStaff: state.staff,
    hadNewTrack: false,
    hadNewStaff: false,
    hadNewVoice: false,
    applyInitialToPrevious: false,
    bar: undefined,
  };
  for (const meta of node.metaData) placeTag(state, pending, meta);
  const bar = barOf(state, pending);
  const beats = node.beats.reduce((sum, beat) => sum + beatCount(beat), 0);
  voiceOf(state, bar, treeIndex).beats += beats;
  state.walk.bars.push({ node, treeIndex, track: bar.track, staff: bar.staff, bar: bar.index, voice: state.voiceIndex, beats });
  finishBar(state, node);
}

/** A walk that knows no place. Rules that are given it report their problems without positions. */
export function emptyWalk(): Walk {
  return { bars: [], tags: [], tracks: [], masterBars: 0, problems: [] };
}

export function walkTree(tree: ScoreNode): Walk {
  const walk = emptyWalk();
  const { track, firstStaff } = addTrack(walk);
  const state: State = {
    walk,
    track,
    firstStaff,
    staff: firstStaff,
    barIndex: 0,
    voiceIndex: 0,
    ignoredInitialVoice: false,
    ignoredInitialStaff: false,
    ignoredInitialTrack: false,
    barWise: false,
    completedABar: false,
  };
  if (tree.bars.length === 0) currentBar(state);
  tree.bars.forEach((node, treeIndex) => placeBarNode(state, node, treeIndex));
  return walk;
}
