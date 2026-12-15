/** Parst Eingaben wie "12,50" oder "12.5" in Euro; null bei ungültig. */
export function parseAmount(input: FormDataEntryValue | null): number | null {
  const s = String(input ?? "").trim().replace(/\s/g, "").replace(",", ".");
  if (!/^-?\d+(\.\d{1,2})?$/.test(s)) return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

export function isIsoDate(s: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s));
}
