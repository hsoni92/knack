/**
 * Subsequence fuzzy matcher (fzf-style scoring) for the knack guide search bar.
 */

/**
 * @param {string} query
 * @param {string} text
 * @returns {{ score: number } | null}
 */
export function fuzzyMatch(query, text) {
  const q = String(query ?? '').trim().toLowerCase();
  if (!q) return { score: 1 };

  const t = String(text ?? '').toLowerCase();
  let qi = 0;
  let score = 0;
  let consecutive = 0;
  let lastTi = -2;

  for (let ti = 0; ti < t.length && qi < q.length; ti++) {
    if (t[ti] !== q[qi]) continue;
    consecutive = lastTi === ti - 1 ? consecutive + 1 : 1;
    const wordBoundary = ti === 0 || /[\s/_-]/.test(t[ti - 1]);
    score += consecutive * 3 + (wordBoundary ? 12 : 0) + Math.max(0, 8 - ti);
    lastTi = ti;
    qi++;
  }

  if (qi < q.length) return null;
  return { score };
}

/**
 * @template T
 * @param {T[]} items
 * @param {string} query
 * @param {(item: T) => string} toHaystack
 */
export function fuzzyFilter(items, query, toHaystack) {
  const trimmed = String(query ?? '').trim();
  if (!trimmed) {
    return items.map((item) => ({ item, score: 0 }));
  }

  return items
    .map((item) => {
      const match = fuzzyMatch(trimmed, toHaystack(item));
      return match ? { item, score: match.score } : null;
    })
    .filter(Boolean)
    .sort((a, b) => b.score - a.score || String(a.item.command).localeCompare(String(b.item.command)));
}