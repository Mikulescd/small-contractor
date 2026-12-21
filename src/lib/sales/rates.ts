/** Commission rates are whole basis points (1000 = 10%), so 12.5% never becomes 12.499999%. */

/** "12.5" or "12.5%" → 1250. Null unless it's above 0, at most 100, with up to 2 decimals. */
export function parseRate(input: string): number | null {
  const match = /^(\d{1,3})?(?:\.(\d{1,2}))?\s*%?$/.exec(input.trim());
  if (!match || (match[1] === undefined && match[2] === undefined)) return null;
  const rate = Number(match[1] ?? 0) * 100 + Number((match[2] ?? "").padEnd(2, "0"));
  return rate >= 1 && rate <= 10_000 ? rate : null;
}

/** 1250 → "12.5", for an edit box. */
export function rateInput(rateBp: number): string {
  return String(rateBp / 100);
}

/** 1250 → "12.5%". */
export function formatRate(rateBp: number): string {
  return `${rateInput(rateBp)}%`;
}

/** "Tier 1 (10%)" */
export function tierLabel(tier: { name: string; rateBp: number }): string {
  return `${tier.name} (${formatRate(tier.rateBp)})`;
}
