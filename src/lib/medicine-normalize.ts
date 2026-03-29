/** Canonical key for matching inventory and medicine master rows. */
export function normalizeMedicineName(name: string): string {
  return name.toLowerCase().replace(/\s+/g, " ").trim();
}
