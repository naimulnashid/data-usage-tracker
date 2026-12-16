/**
 * By App's search: which apps a typed query keeps.
 *
 * An app answers to every name it has been known by -- the shown name, the
 * name before a rename, and its key (the family key on the laptop, the uid
 * on a phone) -- so a renamed app is still found by what Windows or Android
 * called it. Every word of the query must appear somewhere, in any order,
 * ignoring case and accents.
 *
 * Kept apart from the component so the self-test can import it.
 */

/** Lower case, accents stripped, so "cafe" finds "Café". */
function fold(s: string): string {
  return s.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
}

/** The words of a query, folded; empty when the query is only spaces. */
export function queryWords(query: string): string[] {
  return fold(query).split(/\s+/).filter(Boolean);
}

/** One string to search, built from every name the app answers to. */
export function searchText(names: (string | undefined | null)[]): string {
  return fold(names.filter(Boolean).join('\n'));
}

/** Does an app's search text hold every word of the query? */
export function matchesQuery(text: string, words: string[]): boolean {
  return words.every((w) => text.includes(w));
}
