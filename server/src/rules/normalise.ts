/**
 * R4 text matching (decision 12): compare after normalising ONLY
 * case, extra whitespace and punctuation; then require an exact match.
 *
 * Deliberately NOT done (any difference goes to a human reviewer instead):
 * - removing accents ("José" vs "Jose" may be a transliteration or a different person)
 * - expanding initials ("P. Sharma" vs "Priya Sharma")
 * - fuzzy / "close enough" matching
 */

/** Lower-case, turn punctuation into spaces, collapse repeated spaces, trim. */
export function normalise(value: string): string {
  return value
    .toLowerCase()
    .replace(/\p{P}/gu, " ") // \p{P} = any Unicode punctuation (. , ' - etc.)
    .replace(/\s+/g, " ") // tabs, newlines, double spaces -> one space
    .trim();
}

/** True when both values are non-empty and identical after normalising. */
export function matchesAfterNormalising(formValue: string, documentValue: string): boolean {
  const a = normalise(formValue);
  const b = normalise(documentValue);
  return a !== "" && a === b;
}
