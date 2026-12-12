/** Pure helpers behind the searchable dropdown (kept free of React so they can be unit tested). */

export type SelectOption = { value: string; label: string; disabled?: boolean };

/** Lower-case, strip accents and collapse spaces so "Ahmedābād " matches "ahmedabad". */
export function normalize(s: string): string {
  return s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/\s+/g, " ").trim();
}

/**
 * Filter options by a typed query. Every word of the query must appear in the label
 * (in any order), so "dps surat" finds "Delhi Public School (DPS), Surat".
 * Labels that start with the query come first, then labels with a word starting with it,
 * then everything else, keeping the original order inside each group.
 */
export function filterOptions<T extends SelectOption>(options: T[], query: string): T[] {
  const q = normalize(query);
  if (!q) return options;
  const words = q.split(" ");
  const ranked: { o: T; rank: number; i: number }[] = [];
  options.forEach((o, i) => {
    const label = normalize(o.label);
    if (!words.every((w) => label.includes(w))) return;
    const rank = label.startsWith(q) ? 0 : (" " + label).includes(" " + words[0]) ? 1 : 2;
    ranked.push({ o, rank, i });
  });
  return ranked.sort((a, b) => a.rank - b.rank || a.i - b.i).map((r) => r.o);
}

/** Every dropdown with a real choice gets a search box (Amit asked for search everywhere). */
export const SEARCH_THRESHOLD = 2;
