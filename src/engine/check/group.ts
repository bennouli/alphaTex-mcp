/** A list that is known to have a first item. */
export type Group<Item> = [Item, ...Item[]];

/** Splits items that are sorted by a whole number into runs without a gap. No run is empty. */
export function runsOf<Item>(items: Iterable<Item>, numberOf: (item: Item) => number): Group<Item>[] {
  const runs: Group<Item>[] = [];
  for (const item of items) {
    const run = runs.at(-1);
    if (run && numberOf(run[0]) + run.length === numberOf(item)) run.push(item);
    else runs.push([item]);
  }
  return runs;
}

/** Sorts items into groups by a key, in the order of their first appearance. No group is empty. */
export function groupBy<Item, Key>(items: Iterable<Item>, keyOf: (item: Item) => Key): Map<Key, Group<Item>> {
  const groups = new Map<Key, Group<Item>>();
  for (const item of items) {
    const key = keyOf(item);
    const group = groups.get(key);
    if (group) group.push(item);
    else groups.set(key, [item]);
  }
  return groups;
}
