/** Money is stored as integer cents (CLAUDE.md rule 6). These convert to/from what people type. */

const MONEY_RE = /^\d+(\.\d{1,2})?$/;

/** "12,500.5" / "$12500.50" → 1250050. "" → null. Returns undefined if not a valid amount. */
export function parseMoneyToCents(input: string): number | null | undefined {
  const cleaned = input.trim().replace(/[$,\s]/g, "");
  if (cleaned === "") return null;
  if (!MONEY_RE.test(cleaned)) return undefined;
  const [dollars, fraction = ""] = cleaned.split(".");
  const cents = Number(dollars) * 100 + Number(fraction.padEnd(2, "0"));
  return Number.isSafeInteger(cents) && cents <= 2_000_000_000 ? cents : undefined;
}

/** 1250050 → "$12,500.50"; whole dollars drop the cents: 1250000 → "$12,500". */
export function formatCents(cents: number | null | undefined): string {
  if (cents == null) return "";
  const whole = cents % 100 === 0;
  return (cents / 100).toLocaleString("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: whole ? 0 : 2,
    maximumFractionDigits: 2,
  });
}

/** 1250050 → "12500.50" for an edit form field. */
export function centsToInput(cents: number | null | undefined): string {
  if (cents == null) return "";
  return cents % 100 === 0 ? String(cents / 100) : (cents / 100).toFixed(2);
}
