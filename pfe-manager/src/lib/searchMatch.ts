/** Normalize for search: lowercase, strip accents. */
export function normSearch(s: string): string {
  return (s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
}

/** True when `value` starts with `query` (prefix match). */
export function startsWithSearch(query: string, value: string): boolean {
  const q = normSearch(query);
  if (!q) return true;
  return normSearch(value).startsWith(q);
}

/** True when any non-empty field starts with `query`. */
export function matchesAnyPrefix(query: string, ...fields: string[]): boolean {
  const q = normSearch(query);
  if (!q) return true;
  return fields
    .map((f) => (f || "").trim())
    .filter(Boolean)
    .some((f) => normSearch(f).startsWith(q));
}

/** User search: name must start with query; optional email (@) or Apogée (3+ chars). */
export function matchesUserSearchQuery(
  query: string,
  user: { full_name?: string; name?: string; email?: string; code_apogee?: string },
  options?: { allowEmail?: boolean; allowApogee?: boolean }
): boolean {
  const displayName = (user.full_name || user.name || "").trim();
  if (startsWithSearch(query, displayName)) return true;

  const q = normSearch(query);
  if (!q) return true;

  if (options?.allowEmail && user.email && q.includes("@") && normSearch(user.email).startsWith(q)) {
    return true;
  }
  if (options?.allowApogee && user.code_apogee && q.length >= 3 && normSearch(user.code_apogee).startsWith(q)) {
    return true;
  }
  return false;
}
