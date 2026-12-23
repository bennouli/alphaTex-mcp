/**
 * The reference as the engine serves it: our guides and alphaTab's data in one index, built on the
 * first request, because reading every example with the checker takes a moment that validation
 * should not pay for.
 */
import { MAX_REFERENCE_LENGTH } from '../../limits.js';
import type { ReferenceEntry, ReferenceQuery } from '../../shapes.js';
import { basicsText, cappedReply, foundText, fullText, overviewText, searchText } from './format.js';
import { alphaTabEntries } from './index.js';
import { findTopics, searchEntries } from './lookup.js';
import { ownEntries } from './own.js';

function searchReply(index: readonly ReferenceEntry[], search: string): string {
  return searchText(search, searchEntries(index, search));
}

/** The topics in the order asked, as far as they fit, then the hits of the search when there is one. */
function topicsReply(index: readonly ReferenceEntry[], topics: readonly string[], search: string | null): string {
  const blocks = findTopics(index, topics).map((found) => ({ asked: found.asked, text: foundText(found) }));
  return cappedReply(blocks, search === null ? [] : [searchReply(index, search)], MAX_REFERENCE_LENGTH);
}

/** The text for a query. Pure: the same index and query give the same text. */
export function replyTo(index: readonly ReferenceEntry[], query: ReferenceQuery): string {
  switch (query.kind) {
    case 'overview':
      return overviewText(index);
    case 'topics':
      return topicsReply(index, query.topics, query.search);
    case 'search':
      return searchReply(index, query.search);
    case 'resource':
      return query.which === 'basics' ? basicsText(index) : fullText(index);
  }
}

let index: readonly ReferenceEntry[] | undefined;

/** Our guides first, then every tag and property of alphaTab. Built once. */
export function referenceIndex(): readonly ReferenceEntry[] {
  index ??= [...ownEntries(), ...alphaTabEntries()];
  return index;
}

export function referenceText(query: ReferenceQuery): string {
  return replyTo(referenceIndex(), query);
}
