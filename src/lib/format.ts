export const fmtEuro = (n: number) =>
  new Intl.NumberFormat("de-DE", { style: "currency", currency: "EUR" }).format(n);

export const fmtDate = (iso: string | null | undefined) =>
  iso ? iso.slice(0, 10).split("-").reverse().join(".") : "–";

export const fmtDateTime = (iso: string | null | undefined) =>
  iso
    ? new Intl.DateTimeFormat("de-DE", { dateStyle: "short", timeStyle: "short", timeZone: "Europe/Berlin" }).format(new Date(iso))
    : "–";

export const LEDGER_LABELS: Record<string, string> = {
  forderung: "Fällige Zahlung",
  zahlung: "Zahlung",
  gutschrift: "Gutschrift",
  belastung: "Belastung",
  storno: "Storno",
};
