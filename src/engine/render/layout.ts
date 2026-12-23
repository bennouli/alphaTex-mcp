/** alphaTab lays a score out and draws it as SVG, strip by strip. Nothing here changes what alphaTab draws. */
import * as alphaTab from '@coderline/alphatab';
import { IMAGE_WIDTH } from '../../limits.js';
import type { Part } from './split.js';

type Score = alphaTab.model.Score;
type Strip = alphaTab.rendering.RenderFinishedEventArgs;

/** What alphaTab is asked to lay out. */
export interface LayoutRange {
  /** Indexes of the tracks from 0, in the order of the score. */
  readonly trackIndexes: readonly number[];
  /** From 1. */
  readonly startBar: number;
  readonly barCount: number;
}

/** The fonts of alphaTab that are set one by one. The others are in a list by element. */
const namedFonts = ['tablatureFont', 'graceFont', 'numberedNotationFont', 'numberedNotationGraceFont'] as const;

/**
 * Page layout at pixel ratio 1, drawn as SVG at once. All text is set in the two bundled
 * families: alphaTab's own defaults name fonts of the machine, which are not loaded.
 */
function settingsFor(range: LayoutRange): alphaTab.Settings {
  const settings = new alphaTab.Settings();
  settings.core.engine = 'svg';
  settings.core.enableLazyLoading = false;
  settings.core.logLevel = alphaTab.LogLevel.None;
  settings.display.startBar = range.startBar;
  settings.display.barCount = range.barCount;
  const { resources } = settings.display;
  for (const name of namedFonts) resources[name].families = ['Noto Sans'];
  for (const font of resources.elementFonts.values()) font.families = [font.families.includes('sans-serif') ? 'Noto Sans' : 'Noto Serif'];
  return settings;
}

/** A strip as plain data. alphaTab counts bars from 0 and gives -1 to a strip that holds none. */
function partOf(strip: Strip): Part {
  const bars = strip.firstMasterBarIndex < 0 ? null : { first: strip.firstMasterBarIndex + 1, last: strip.lastMasterBarIndex + 1 };
  return { x: strip.x, y: strip.y, width: strip.width, height: strip.height, bars, svg: String(strip.renderResult) };
}

/**
 * The strips of one render, from the top of the page down: the header, then every system.
 * Each call is a render of its own, so the first system of what it returns carries alphaTab's credit.
 */
export function layoutParts(score: Score, range: LayoutRange): Part[] {
  const renderer = new alphaTab.rendering.ScoreRenderer(settingsFor(range));
  renderer.width = IMAGE_WIDTH;
  const parts: Part[] = [];
  const errors: Error[] = [];
  renderer.partialRenderFinished.on((strip) => parts.push(partOf(strip)));
  renderer.error.on((error) => errors.push(error));
  // The call is synchronous: every strip has arrived when it returns.
  renderer.renderScore(score, [...range.trackIndexes]);
  const [error] = errors;
  if (error) throw error;
  return parts;
}
