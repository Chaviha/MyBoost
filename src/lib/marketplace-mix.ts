type Owned = { owner_id?: string; business_id?: string; business_name?: string };

/**
 * Fisher–Yates shuffle. Returns a new array; does not mutate the input.
 * Used so marketplace order rotates on every refresh.
 */
export function shuffle<T>(items: T[]): T[] {
  const arr = items.slice();
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/**
 * Mixes a marketplace list so listings from different owners alternate
 * (A1, B1, C1, A2, B2, …) instead of showing all of one owner's items before the next.
 *
 * Owner order is shuffled first so the rotation changes on every refresh,
 * while still fair-alternating between owners.
 */
export function interleaveByOwner<T>(items: T[]): T[] {
  const groups = new Map<string, T[]>();
  for (const item of items) {
    const o = item as unknown as Owned;
    const key = String(o.owner_id || o.business_id || o.business_name || "");
    const bucket = groups.get(key);
    if (bucket) bucket.push(item);
    else groups.set(key, [item]);
  }

  // Shuffle the order of owner groups so refresh rotates which owner appears first
  const lists = shuffle([...groups.values()]);

  // Also lightly shuffle inside each owner group for extra variety
  for (let i = 0; i < lists.length; i++) {
    lists[i] = shuffle(lists[i]);
  }

  const mixed: T[] = [];
  for (let round = 0; mixed.length < items.length; round++) {
    for (const list of lists) if (round < list.length) mixed.push(list[round]);
  }
  return mixed;
}

/**
 * Simple full shuffle (use when interleaving by owner is not needed).
 */
export function rotateMarketplace<T>(items: T[]): T[] {
  return shuffle(items);
}
