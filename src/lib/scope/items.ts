/** The company's scope list (Sales settings) and what a job's answers look like. Migration 0031. */

export const SCOPE_SECTIONS = ["roofing", "trades"] as const;
export type ScopeSection = (typeof SCOPE_SECTIONS)[number];
export const SCOPE_SECTION_LABELS: Record<ScopeSection, string> = {
  roofing: "Roofing",
  trades: "Additional trades",
};

export type ScopeItem = {
  id: string;
  section: ScopeSection;
  name: string;
  /** Pick one, e.g. Shingle / Tile / Metal. Empty: nothing to pick. */
  choices: string[];
  /** Asks for a number when set, e.g. "Layers". */
  numberLabel: string | null;
  /** Asks for a short text when set, e.g. "Brand". */
  textLabel: string | null;
  position: number;
  retired: boolean;
};

/** One picked item on a job. */
export type ScopeAnswer = { itemId: string; choice: string | null; amount: number | null; detail: string | null };

export const MAX_CHOICES = 10;

/** "Shingle, Tile ,, Metal" → ["Shingle", "Tile", "Metal"]. */
export function parseChoices(input: string): string[] {
  return input
    .split(",")
    .map((c) => c.trim().replace(/\s+/g, " "))
    .filter(Boolean);
}

/** Why a list of choices can't be saved, or null when it's fine (mirrors scope_choices_ok). */
export function choicesProblem(choices: string[]): string | null {
  if (choices.length > MAX_CHOICES) return `Use ${MAX_CHOICES} choices or fewer`;
  if (choices.some((c) => c.length > 40)) return "Each choice must be 40 characters or fewer";
  if (new Set(choices.map((c) => c.toLowerCase())).size !== choices.length) return "Each choice can only be listed once";
  return null;
}

/** "Shingle · Brand: Owens Corning · Layers: 2" — what a job shows for a picked item. */
export function answerSummary(item: Pick<ScopeItem, "numberLabel" | "textLabel">, answer: ScopeAnswer): string {
  const parts: string[] = [];
  if (answer.choice) parts.push(answer.choice);
  if (item.numberLabel && answer.amount !== null) parts.push(`${item.numberLabel}: ${formatAmount(answer.amount)}`);
  if (item.textLabel && answer.detail) parts.push(`${item.textLabel}: ${answer.detail}`);
  return parts.join(" · ");
}

/** 2 → "2", 2.5 → "2.5". */
export function formatAmount(amount: number): string {
  return Number.isInteger(amount) ? String(amount) : String(Math.round(amount * 100) / 100);
}

type Standard = { section: ScopeSection; name: string; choices?: string[]; numberLabel?: string; textLabel?: string };

/** A starting list a company can add in one tap, then change. Common roofing terms only. */
export const STANDARD_SCOPE: Standard[] = [
  { section: "roofing", name: "Tear off", numberLabel: "Layers" },
  { section: "roofing", name: "Base layer", textLabel: "Type" },
  { section: "roofing", name: "Roofing material", choices: ["Shingle", "Tile", "Metal", "Other"], textLabel: "Brand" },
  { section: "roofing", name: "Material color", textLabel: "Color" },
  { section: "roofing", name: "Valleys", textLabel: "Type" },
  { section: "roofing", name: "Drip edge", textLabel: "Color" },
  { section: "roofing", name: "Ridge", textLabel: "Type" },
  { section: "roofing", name: "Ventilation", numberLabel: "How many", textLabel: "Type" },
  { section: "roofing", name: "Plumbing jacks", numberLabel: "How many" },
  { section: "roofing", name: "Decking", numberLabel: "Sheets", textLabel: "Type" },
  { section: "roofing", name: "Re-deck", choices: ["Tear off", "Overlay"] },
  { section: "roofing", name: "Skylights", choices: ["Replace", "Re-use"], numberLabel: "How many" },
  { section: "roofing", name: "Protect landscape" },
  { section: "trades", name: "Gutters, downspouts and covers", choices: ["Full", "Partial"], textLabel: "Details" },
  { section: "trades", name: "Windows", numberLabel: "How many", textLabel: "Type, screens, glass, beading" },
  { section: "trades", name: "Doors", textLabel: "Details" },
  { section: "trades", name: "Siding", choices: ["Full", "Partial"], textLabel: "Type, color, sides" },
  { section: "trades", name: "Painting and caulking", textLabel: "Details" },
  { section: "trades", name: "Garage doors", textLabel: "Details" },
  { section: "trades", name: "A/C fin comb", textLabel: "Details" },
  { section: "trades", name: "Fence", textLabel: "Details" },
  { section: "trades", name: "Solar", textLabel: "Details" },
  { section: "trades", name: "Other", textLabel: "Details" },
];
