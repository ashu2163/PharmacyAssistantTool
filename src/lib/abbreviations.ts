/** Basic expansion for demo search; later: per-store config table. */
export const ABBREVIATIONS: Record<string, string> = {
  pcm: "paracetamol",
  paracetamol: "paracetamol",
  crocin: "crocin",
  azithro: "azithromycin",
  ors: "ors",
};

export function expandAbbreviation(term: string): string {
  const t = term.trim().toLowerCase();
  return ABBREVIATIONS[t] ?? t;
}
