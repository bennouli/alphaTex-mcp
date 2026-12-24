/** Every limit of the server as a constant. Tool descriptions and error texts are built from these. */

/** The alphaTab that the server is built on. Both alphaTab packages are pinned to exactly this version. */
export const ALPHATAB_VERSION = '1.9.0';

/** Longest alphaTex text a tool reads, as the JavaScript string length. */
export const MAX_TEXT_LENGTH = 100_000;

/**
 * Most beats the `*n` multipliers of one text may add up to, a chord counted once for each of its
 * notes. alphaTab copies a beat n times without a limit of its own. Measured on 2026-12-23: a dense
 * song of 300 bars counts about 23,000. At the limit no shape exhausted the engine. The slowest, all
 * the notes in one bar of a tab, took up to 18 s to draw; spread over bars, one image took under 2 s.
 * 100,000 notes in one bar exhausted the engine.
 */
export const MAX_BEATS = 50_000;

/** Most bar-and-track cells, counted in bar-cells.ts. alphaTab fills every track, staff and voice to the full bar count, at 2 to 3 KB per cell. */
export const MAX_BAR_CELLS = 20_000;

/** How long the engine may take for one request of each kind, its own start included. After that it is killed and replaced. */
export const TIME_LIMITS_MS = { validate: 5_000, reference: 5_000, render: 20_000 } as const;

/** Heap limit of the engine process. Above it, V8 aborts the engine and the server replaces it. */
export const ENGINE_HEAP_LIMIT_MB = 512;

/** Most problems one report lists. The rest is only counted. */
export const MAX_LISTED_PROBLEMS = 25;

/** A value that the text wrote is quoted in a message up to this many characters. */
export const MAX_QUOTED_LENGTH = 40;

/** Longest message of a problem. No message grows with the text. */
export const MAX_MESSAGE_LENGTH = 1_500;

/** How much of alphaTab's own message is kept when ours replaces it. */
export const MAX_ORIGINAL_LENGTH = 300;

/** Most characters of a source line that an excerpt shows. */
export const MAX_EXCERPT_WIDTH = 100;

/** How many characters before the marked place an excerpt of a longer line shows. */
export const EXCERPT_LEAD = 20;

/** Most entries of a list of allowed values that a message shows. */
export const MAX_LIST_ENTRIES = 10;

/** How many items a sentence names from a list of the score, such as the tracks that play. The rest are counted. */
export const MAX_NAMED_ITEMS = 5;

/** Most characters one answer of alphatex_reference holds: the basics and the longest guide together. A longer answer stops at an entry boundary. */
export const MAX_REFERENCE_LENGTH = 25_000;

/** Most hits a search of the reference lists. */
export const MAX_SEARCH_HITS = 10;

/** Most characters of the basics text, which stands for about 2,500 tokens. */
export const MAX_BASICS_LENGTH = 10_000;

/** Most topics one call of alphatex_reference may ask for. */
export const MAX_TOPICS = 50;

/** Longest topic or search word of one call. The longest name alphaTab has is 33 characters. */
export const MAX_TOPIC_LENGTH = 60;

/** Most names offered for a topic the reference does not have. */
export const MAX_TOPIC_SUGGESTIONS = 5;

/** A fret above this is a warning. */
export const MAX_FRET = 30;

/** Instrument numbers run from 0 to this. */
export const MAX_INSTRUMENT_NUMBER = 127;

/** Most instrument names offered for an unknown one. */
export const MAX_INSTRUMENT_SUGGESTIONS = 5;

/** Most tags and effects that are tried on their own when alphaTab fails without saying why. */
export const MAX_CULPRITS_TRIED = 300;

/** Most drum names offered for an unknown one. */
export const MAX_DRUM_SUGGESTIONS = 5;

/** Every image is this many pixels wide: alphaTab lays the page out at this width, and one unit of it is one pixel. */
export const IMAGE_WIDTH = 900;

/** An image is at most this many pixels high, unless one system alone is higher. Up to this height the known clients pass an image on unscaled. */
export const MAX_IMAGE_HEIGHT = 1_568;

/** White space above the first and below the last system of an image, in pixels, so that nothing touches its edge. */
export const IMAGE_MARGIN = 20;

/** No image higher than this is drawn. The Claude API takes no image with a longer side, and the pixels of a higher one would not fit the memory of the engine. */
export const MAX_DRAWN_HEIGHT = 8_000;

/**
 * alphaTab lays out at most this many bars for each image of the budget. An image of whole rests on
 * one staff holds about 200, so the bars beyond this could not be shown anyway, and laying out
 * 20,000 bars takes most of the engine's memory.
 */
export const MAX_BARS_PER_IMAGE = 250;

/** What one result may hold for a client that is not known: one image, within the 150,000 characters that Claude Desktop documents for a tool result. */
export const DEFAULT_IMAGE_BUDGET = { maxImages: 1, maxBase64Chars: 140_000 } as const;

/** What one result may hold for a client that is known to take more, by the name it gives itself. */
export const KNOWN_CLIENT_BUDGETS = { 'claude-code': { maxImages: 8, maxBase64Chars: 900_000 } } as const;

/** Most characters a warning about missing glyphs names. The rest are counted. */
export const MAX_NAMED_CHARACTERS = 20;
