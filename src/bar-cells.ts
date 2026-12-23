/**
 * How many cells alphaTab will make of a text. A cell is one bar of one voice of one staff, and
 * alphaTab fills every voice of every staff up to the length of the longest one. The count reads the
 * text alone, because it runs before alphaTab does. It may be too high. No text is known where
 * it is too low (tests/bar-cells.test.ts looks for one); the memory limit of the engine is the second line.
 */
import { codeText } from './lexing.js';

/** The tags of alphaTab without a parameter, in lower case. What follows one of them is a beat. */
export const tagsWithoutArguments: readonly string[] = [
  'staff', 'voice', 'ac', 'ro', 'ft', 'db', 'showdynamics', 'hidedynamics', 'usesystemsignseparator', 'multibarrest', 'extendbarlines',
  'hideemptystaves', 'hideemptystavesinfirstsystem', 'showsinglestaffbrackets',
];

/** Tags with a parameter that alphaTab reads without it, so that a beat after one of them stays a beat. */
const tagsThatSkipArguments = ['ae', 'bardisplay', 'chorddiagramsinscore', 'defaultstaffdisplay', 'staffdisplay'];

/** After any other tag the next item is its argument, or alphaTab stops at the tag. */
const tagsBeforeBeats: ReadonlySet<string> = new Set([...tagsWithoutArguments, ...tagsThatSkipArguments]);

/** A tag with a look at what follows it, a bar line or a bracket, a dot with the number after it (in ".4x" the item 4x follows the dot), or an item: a note, a number, a multiplier or the quote of a string. */
const tokens = /\\(?<tag>[^ (){}|\\"'.]*)(?= ?\(? ?(?<next>[^ (){}|\\]*))|(?<mark>[(){}|])|(?<dot>\.)(?<number> ?\d+(?![^ .(){}|\\"'*:]))?|["']|[^ .(){}|\\"']+/g;

/** An item that can be one argument and nothing else: a number, a word or a string. In "2r.1" a note follows the number. */
const oneArgument = /^(?:-?\d+|[^\d:*-][^:*]*)$/;

/** A note that is written with its string, such as 3.3, x.3 and -.3. Its duration follows after a second dot. */
const fretted = /^(?:-?\d+|-|x)$/i;

/** A rest, also right after a number, and the start of a chord. */
const restOrChord = /^(?:\d*r|\()$/i;

/** How many dots can follow a value as a part of its beat. A multiplier ends the beat. */
function dotsAfter(item: string): number {
  if (item.includes('*')) return 0;
  return fretted.test(item) ? 2 : 1;
}

/** What a `\voice` tag and a bar line do. Written with quotes the mode is not known, and then neither of them starts over. */
interface VoiceMode {
  /** staffWise: a `\voice` goes back to the first bar. */
  readonly voiceStartsOver: boolean;
  /** barWise: a bar line goes back to the first voice, and only a bar line ends a bar. */
  readonly barLineStartsOver: boolean;
}
const staffWise: VoiceMode = { voiceStartsOver: true, barLineStartsOver: false };
const barWise: VoiceMode = { voiceStartsOver: false, barLineStartsOver: true };
const unknownMode: VoiceMode = { voiceStartsOver: false, barLineStartsOver: false };
const voiceModes: ReadonlyMap<string, VoiceMode> = new Map([['staffwise', staffWise], ['barwise', barWise]]);

/** The staff that is being read. */
class Staff {
  /** Bars that have ended in the voice that is being read. */
  bars = 0;
  /** The voice that is being read, counted from 0. */
  voice = 0;
  voices = 1;
  /** Whether a `\voice` tag has named the voice that is there from the start. */
  voiceNamed = false;
  /** Whether a `\voice` tag has gone back to the first bar. */
  startedOver = false;
  /** Whether a tag has been read that may have made its first bar. */
  tagged = false;
  /** Whether it has a beat, in barWise since its last bar line. */
  heard = false;
}

class Count {
  private staff = new Staff();
  /** The voices of the staves that are read to their end. */
  private closedVoices = 0;
  private longest = 0;
  private mode = staffWise;
  private trackNamed = false;
  private staffNamed = false;
  /** Whether the bar that is being read has a beat. */
  private beats = false;
  /** Whether the bar that is being read has a beat or a tag, so that it exists even without a bar line. */
  private begun = false;
  private barLineSeen = false;
  private depth = 0;
  /** How many more dots can belong to the last beat. */
  private dotsLeft = 0;
  /** How many of them are left after the next braces. */
  private dotsAfterBraces = 0;
  /** Whether the next item may be the argument of the tag before it. */
  private argumentNext = false;

  cells(): number {
    this.leaveBar();
    return Math.max(1, this.longest) * (this.closedVoices + this.staff.voices);
  }

  private endBar(): void {
    this.staff.bars++;
    this.longest = Math.max(this.longest, this.staff.bars);
    this.beats = false;
    this.begun = false;
  }

  /** A track, a staff or a voice ends here, and with it a bar that has something in it. */
  private leaveBar(): void {
    if (this.begun) this.endBar();
  }

  private barLine(): void {
    this.endBar();
    this.barLineSeen = true;
    this.dotsLeft = 0;
    this.depth = 0;
    this.argumentNext = false;
    if (!this.mode.barLineStartsOver) return;
    this.staff.voice = 0;
    this.staff.voiceNamed = false;
    this.staff.heard = false;
  }

  mark(mark: string): void {
    if (mark === '|') this.barLine();
    else if (mark === ')' || mark === '}') this.depth = Math.max(0, this.depth - 1);
    else this.open(mark);
  }

  /** Parentheses hold arguments or a chord. Braces belong to the tag or the beat before them. */
  private open(mark: string): void {
    if (mark === '(') this.item(mark);
    else if (this.depth === 0) this.effects();
    this.argumentNext = false;
    this.depth++;
  }

  /** The first braces after a note are its own, and its duration can follow. All others belong to the beat and end it. */
  private effects(): void {
    this.dotsLeft = Math.min(this.dotsLeft, this.dotsAfterBraces);
    this.dotsAfterBraces = 0;
  }

  /** A dot that cannot belong to the beat before it starts a new bar, as a tag does. A number after it is a beat then. */
  dot(number: string | undefined): void {
    if (this.depth > 0) return;
    if (number && this.dotsLeft > 0) {
      this.dotsLeft--;
      return;
    }
    this.split();
    this.begun = true;
    if (number) this.item(number.trim());
  }

  /** Something that is no tag. Outside all brackets it is the argument of a tag or a part of a beat. */
  item(text: string): void {
    if (this.depth > 0) return;
    if (!this.argumentNext || !oneArgument.test(text)) {
      this.beats = true;
      this.begun = true;
      this.staff.heard = true;
      this.dotsLeft = dotsAfter(text);
      this.dotsAfterBraces = restOrChord.test(text) ? 0 : 1;
    }
    this.argumentNext = false;
  }

  /** @param next What stands after the tag, as far as it is no bracket. */
  tag(name: string, next: string): void {
    this.depth = 0;
    this.dotsLeft = 0;
    if (name === 'track') this.trackTag();
    else if (name === 'staff') this.staffTag();
    else if (name === 'voice') this.voiceTag();
    else this.otherTag();
    if (name === 'voicemode') this.mode = voiceModes.get(next.toLowerCase()) || unknownMode;
    this.argumentNext = !tagsBeforeBeats.has(name);
  }

  /** Nothing of the score exists yet. Tags alone do not change that: alphaTab holds them back until the first bar. */
  private atStart(): boolean {
    return this.longest === 0 && this.closedVoices === 0 && !this.beats;
  }

  /** The first `\track` names the track that is there from the start. After a `\staff` alphaTab gives that track an empty first bar. */
  private trackTag(): void {
    if (this.trackNamed || !this.atStart()) this.newStaff();
    else if (this.staffNamed) this.endBar();
    this.trackNamed = true;
    this.staffNamed = false;
  }

  /** The first `\staff` of a track names the staff that is there from the start. */
  private staffTag(): void {
    const { bars, tagged, startedOver } = this.staff;
    const empty = bars === 0 && !startedOver && !tagged && !this.beats;
    if (this.staffNamed || !(empty || this.atStart())) this.newStaff();
    this.staffNamed = true;
  }

  private newStaff(): void {
    this.leaveBar();
    this.closedVoices += this.staff.voices;
    this.staff = new Staff();
  }

  /** The first `\voice` of a staff names the voice that is there from the start, and in barWise so does the first one of each bar. */
  private voiceTag(): void {
    const { staff, mode } = this;
    const nothingBefore = !staff.heard && (mode.barLineStartsOver || staff.bars === 0);
    if (nothingBefore && staff.voice === 0 && !staff.voiceNamed && !staff.startedOver) staff.voiceNamed = true;
    else {
      staff.voice++;
      staff.voices = Math.max(staff.voices, staff.voice + 1);
      if (mode.voiceStartsOver) this.startOver();
    }
    // Even at the end of the text the tag belongs to a bar.
    this.begun = true;
  }

  private startOver(): void {
    const certain = this.staff.bars + (this.beats ? 1 : 0);
    this.leaveBar();
    this.staff.startedOver = true;
    // After a single bar alphaTab may ignore the tag and go on with the second one.
    if (certain > 1) this.staff.bars = 0;
  }

  /** After a beat a tag or a stray dot starts a new bar. In barWise it does so only before the first bar line of the text. */
  private split(): void {
    if (this.beats && !(this.mode.barLineStartsOver && this.barLineSeen)) this.endBar();
  }

  private otherTag(): void {
    this.split();
    this.begun = true;
    this.staff.tagged = true;
  }
}

/** The cells of a text: the bars of its longest voice, times the voices of all staves of all tracks. */
export function barCells(text: string): number {
  const count = new Count();
  for (const { 0: token, groups } of codeText(text).matchAll(tokens)) {
    if (groups?.['tag'] !== undefined) count.tag(groups['tag'].toLowerCase(), groups['next'] || '');
    else if (groups?.['mark']) count.mark(token);
    else if (groups?.['dot']) count.dot(groups['number']);
    else count.item(token);
  }
  return count.cells();
}
