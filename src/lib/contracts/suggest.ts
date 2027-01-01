import type { ScopeItem } from "@/lib/scope/items";

import { contractDefaultSize, fieldSigner, type ContractField, type ContractKey, type PlainKey } from "./fields";

/**
 * Suggests boxes for a contract PDF from the text on its pages: a box after each label it knows
 * ("Owner Name:", "Claim #:", "Rep Signature:"), a mark on each ⃝ beside a scope item or one of its
 * choices, and the deductible timing marks. Owners check and move them in the preview; nothing is
 * placed on cancellation forms, which the customer fills in later.
 */

/** A run of text on a page. Positions are fractions of the page from the top left; y is the top. */
export type TextItem = { str: string; x: number; y: number; w: number; h: number };

type Piece = { kind: "text" | "circle" | "blank"; str: string; x: number; w: number; y: number; h: number };

const CIRCLE = "\u20DD";

/** Splits text into words, ⃝ circles and ____ blanks, guessing each part's position from its share of the characters. */
function piecesOf(item: TextItem): Piece[] {
  const chars = [...item.str];
  if (!chars.length) return [];
  const per = item.w / chars.length;
  const out: Piece[] = [];
  const re = new RegExp(`${CIRCLE}|_{3,}|[^${CIRCLE}_]+|_{1,2}`, "gu");
  let index = 0;
  for (const m of item.str.matchAll(re)) {
    const part = m[0];
    const len = [...part].length;
    const x = item.x + per * index;
    index += len;
    if (part === CIRCLE) out.push({ kind: "circle", str: part, x, w: per, y: item.y, h: item.h });
    else if (/^_{3,}$/.test(part)) out.push({ kind: "blank", str: part, x, w: per * len, y: item.y, h: item.h });
    else if (part.trim() && !/^_{1,2}$/.test(part)) {
      const lead = part.length - part.trimStart().length;
      out.push({ kind: "text", str: part.trim(), x: x + per * lead, w: per * part.trim().length, y: item.y, h: item.h });
    }
  }
  return out;
}

/** Pieces grouped into lines, top to bottom, each left to right. */
function linesOf(items: TextItem[]): Piece[][] {
  const pieces = items.flatMap(piecesOf).sort((a, b) => a.y - b.y || a.x - b.x);
  const lines: Piece[][] = [];
  for (const p of pieces) {
    const line = lines.at(-1);
    if (line && Math.abs(line[0]!.y - p.y) < Math.max(0.004, p.h * 0.4)) line.push(p);
    else lines.push([p]);
  }
  return lines.map((l) => l.sort((a, b) => a.x - b.x));
}

const norm = (s: string) =>
  s
    .toLowerCase()
    .replace(/[’‘]/g, "'")
    .replace(/\s+/g, " ")
    .replace(/[\s:]+$/, "")
    .trim();

type Rule = { re: RegExp; key: PlainKey | "date"; place?: "right" | "left" | "below" };

const RULES: Rule[] = [
  { re: /^owner name$/, key: "owner1_name" },
  { re: /^(owner|property) address$/, key: "property_address" },
  { re: /^owner phone$/, key: "owner1_phone" },
  { re: /^owner email$/, key: "owner1_email" },
  { re: /^insurance (company|carrier)$/, key: "insurance_company" },
  { re: /^claim (#|number|no\.?)$/, key: "claim_number" },
  { re: /^policy (#|number|no\.?)$/, key: "policy_number" },
  { re: /^estimated start( date)?$/, key: "estimated_start" },
  { re: /^estimated (date of )?completion( date)?$/, key: "estimated_completion" },
  { re: /^(home)?owner('s)? signature$|^buyer'?s signature$/, key: "owner1_signature" },
  { re: /^rep signature$/, key: "rep_signature" },
  { re: /^(company )?rep name$/, key: "rep_name" },
  { re: /^(company )?rep phone$/, key: "rep_phone" },
  { re: /^(company )?rep email$/, key: "rep_email" },
  { re: /^by$/, key: "company_signature" },
  { re: /^title$/, key: "company_signer_title" },
  { re: /^date of transaction$/, key: "contract_date" },
  { re: /^(date( signed)?|dated)$/, key: "date" },
  { re: /^initials\.?$/, key: "owner1_initials", place: "left" },
  { re: /found at$/, key: "warranty_url" },
  { re: /^notes(\/upgrades)?$/, key: "notes", place: "below" },
  { re: /^exclusions\b/, key: "exclusions" },
  { re: /midnight of$/, key: "cancel_by" },
  { re: /relating to$/, key: "job_title" },
  { re: /^\(name of$/, key: "owner_names", place: "left" },
];

/** Keys that mean someone signs, so they stay off cancellation forms. */
const SIGNING = new Set<string>(["owner1_signature", "owner1_initials", "owner1_date", "date", "rep_signature", "company_signature"]);

const MONEY_LINES: [RegExp, PlainKey][] = [
  [/^deductible/, "deductible"],
  [/^upgrades/, "upgrades"],
  [/^total out of pocket/, "out_of_pocket"],
  [/^(contract (price|sum)|total (price|contract))/, "contract_price"],
];

/** "Tear off" and "TEAROFF" compare equal. */
const squash = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");
const stem = (w: string) => w.replace(/[^a-z0-9/&-]/g, "").replace(/s$/, "");
const words = (s: string) => norm(s).replace(/\(.*?\)/g, " ").split(/[\s,]+/).map(stem).filter(Boolean);

/** How many leading words of the label match the item's name. */
function nameScore(label: string, item: ScopeItem): number {
  const a = words(label);
  const b = words(item.name);
  let n = 0;
  while (n < a.length && n < b.length && a[n] === b[n]) n++;
  return n;
}

type Draft = Omit<ContractField, "id">;

export function suggestContractFields(pages: TextItem[][], items: ScopeItem[]): Draft[] {
  const active = items.filter((i) => !i.retired);
  const out: Draft[] = [];

  pages.forEach((pageItems, page) => {
    const cancelForm = pageItems.some((t) => /i hereby cancel/i.test(t.str));
    const lines = linesOf(pageItems);

    const add = (key: ContractKey, x: number, y: number, w: number, h: number, extra: Partial<Draft> = {}) => {
      const cx = Math.min(Math.max(x, 0), 0.99);
      const cy = Math.min(Math.max(y, 0), 0.99);
      out.push({ key, page, x: cx, y: cy, w: Math.min(w, 1 - cx), h: Math.min(h, 1 - cy), ...extra });
    };

    /** A box after the label: over the blank that follows, or up to the next text on the line. */
    const placeRight = (line: Piece[], at: number, key: ContractKey) => {
      const label = line[at]!;
      const next = line[at + 1];
      const start = label.x + label.w + 0.004;
      const kind = contractDefaultSize({ key });
      const signature = key.endsWith("_signature");
      const h = label.h * 1.15;
      let x = start;
      let end: number;
      if (next?.kind === "blank") {
        x = next.x;
        end = next.x + next.w;
      } else {
        // Leave room for a label whose box goes on its left ("____ Initials").
        const leftLabel = next && next.kind === "text" && RULES.some((r) => r.place === "left" && r.re.test(norm(next.str)));
        const run = key === "exclusions" || key === "property_address" ? 0.6 : 0.3;
        end = next ? next.x - 0.008 - (leftLabel ? 0.09 : 0) : Math.min(start + run, 0.95);
      }
      if (end - x < 0.04) return;
      if (!signature) return add(key, x, label.y - label.h * 0.1, end - x, h);
      // Signatures sit on the line and reach up, but not into the line above.
      const bottom = label.y + label.h;
      const above = lineAbove(label);
      const top = Math.max(bottom - kind.h, above === null ? 0 : above + 0.002);
      add(key, x, top, end - x, Math.max(bottom - top, h));
    };

    /** The bottom of the nearest text above this piece that overlaps it sideways, if any. */
    const lineAbove = (p: Piece): number | null => {
      let best: number | null = null;
      for (const l of lines) {
        for (const q of l) {
          const bottom = q.y + q.h;
          if (bottom <= p.y + 0.0005 && q.x < p.x + 0.3 && p.x < q.x + q.w && (best === null || bottom > best)) best = bottom;
        }
      }
      return best;
    };

    lines.forEach((line, li) => {
      const seen = new Set<string>();
      let anchor: ScopeItem | null = null;

      const signerNear = (at: number): "owner1" | "owner2" | "rep" | "company" | null => {
        const from = (ps: Piece[], upTo = ps.length) => {
          for (let i = upTo - 1; i >= 0; i--) {
            const p = ps[i]!;
            if (p.kind !== "text") continue;
            const rule = RULES.find((r) => r.re.test(norm(p.str)));
            if (!rule || rule.key === "date") continue;
            const signer = fieldSigner({ key: rule.key as PlainKey });
            if (signer) return signer;
          }
          return null;
        };
        const here = from(line, at);
        if (here) {
          // The second owner's name or signature on a line means the later date is theirs.
          const owners = line.slice(0, at).filter((p) => p.kind === "text" && /^owner (name|signature)/.test(norm(p.str))).length;
          return here === "owner1" && owners >= 2 ? "owner2" : here;
        }
        for (const other of [lines[li + 1], lines[li - 1]]) {
          if (other && Math.abs(other[0]!.y - line[0]!.y) < 0.045) {
            const found = from(other);
            if (found) return found;
          }
        }
        return null;
      };

      const firstText = norm(line.find((p) => p.kind === "text")?.str ?? "");

      line.forEach((p, i) => {
        if (p.kind === "circle") {
          // The words after this circle, up to the next circle or blank.
          const label: Piece[] = [];
          for (let j = i + 1; j < line.length && line[j]!.kind === "text"; j++) label.push(line[j]!);
          const text = norm(label.map((l) => l.str).join(" "));
          if (!text) return;
          const cx = p.w < 0.002 ? p.x - 0.01 : p.x;
          const size = contractDefaultSize({ key: "scope_mark" });
          const markAt = (key: ContractKey, extra: Partial<Draft> = {}) =>
            add(key, cx + Math.max(p.w, 0.013) / 2 - size.w / 2, p.y + p.h / 2 - size.h / 2, size.w, size.h, extra);

          if (/^on signing/.test(text)) return markAt("deductible_signing");
          if (/^on commencement/.test(text)) return markAt("deductible_commencement");

          const first = label[0]!;
          const choiceText = squash(norm(first.str).replace(/\(.*$/, ""));
          const hasChoice = (it: ScopeItem) => it.choices.some((c) => squash(c) === choiceText);
          const choiceMark = (it: ScopeItem) => {
            anchor = it;
            return markAt("scope_choice", { itemId: it.id, choice: it.choices.find((c) => squash(c) === choiceText)! });
          };
          const scored = active.map((it) => ({ it, score: nameScore(text, it) })).sort((a, b) => b.score - a.score);
          // In order: a choice of the item this line is about; an item named exactly this; a choice
          // only one item has; the item whose name starts the same way.
          if (anchor && hasChoice(anchor)) return choiceMark(anchor);
          const exact = scored.filter((s) => s.score > 0 && s.score === words(s.it.name).length);
          const byChoice = active.filter(hasChoice);
          if (!exact.length && byChoice.length === 1) return choiceMark(byChoice[0]!);
          const best = exact[0] ?? scored[0];
          if (!best || best.score === 0 || (!exact.length && scored[1]?.score === best.score)) return;
          anchor = best.it;
          markAt("scope_mark", { itemId: best.it.id });
          // Room for the answers after the words, before whatever comes next.
          const last = label.at(-1)!;
          const after = line[i + 1 + label.length];
          const start = last.x + last.w + 0.006;
          const end = Math.min(after ? after.x - 0.008 : start + 0.3, start + 0.35);
          const it = best.it;
          const key: ContractKey | null =
            it.numberLabel && it.textLabel ? "scope_summary" : it.numberLabel ? "scope_number" : it.textLabel ? "scope_text" : null;
          if (key && end - start >= 0.05) add(key, start, p.y - p.h * 0.1, end - start, p.h * 1.2, { itemId: it.id });
          return;
        }

        if (p.kind !== "text") return;
        const text = norm(p.str);

        if (text === "$") {
          const money = MONEY_LINES.find(([re]) => re.test(firstText));
          if (money) add(money[1], p.x + p.w + 0.004, p.y - p.h * 0.1, 0.15, p.h * 1.2);
          return;
        }

        // A line label without a circle can still say which item the choices after it belong to.
        if (!anchor) {
          const scored = active.map((it) => ({ it, score: nameScore(text, it) })).sort((a, b) => b.score - a.score);
          if (scored[0] && scored[0].score > 0 && scored[1]?.score !== scored[0].score && line[i - 1]?.kind !== "circle") {
            anchor = scored[0].it;
          }
        }

        const rule = RULES.find((r) => r.re.test(text));
        if (!rule) return;
        if (cancelForm && SIGNING.has(rule.key)) return;
        let key: ContractKey;
        if (rule.key === "date") {
          const signer = signerNear(i);
          key = signer ? (`${signer}_date` as PlainKey) : "contract_date";
        } else key = rule.key;
        // The same owner label twice on a line: the second is Owner 2's.
        if (key.startsWith("owner1_") && seen.has(key)) key = key.replace("owner1_", "owner2_") as PlainKey;
        seen.add(key);

        if (rule.place === "left") {
          const prev = line[i - 1];
          const size = contractDefaultSize({ key });
          const start = prev ? Math.max(prev.x + prev.w + 0.006, p.x - 0.2) : Math.max(p.x - size.w - 0.006, 0);
          const end = p.x - 0.006;
          const x = key === "owner1_initials" ? Math.max(start, end - size.w) : start;
          if (end - x >= 0.03) add(key, x, p.y - p.h * 0.6, end - x, Math.max(size.h, p.h * 1.6));
          return;
        }
        if (rule.place === "below") {
          const nextLine = lines[li + 1];
          const top = p.y + p.h * 1.2;
          const bottom = nextLine ? nextLine[0]!.y - 0.003 : top + 0.06;
          if (bottom - top >= 0.01) add(key, p.x, top, 0.95 - p.x, Math.min(bottom - top, 0.15));
          return;
        }
        placeRight(line, i, key);
      });
    });
  });
  return out;
}

/** True when a suggested box is already there: same thing, overlapping, on the same page. */
export function alreadyPlaced(existing: readonly ContractField[], draft: Draft): boolean {
  return existing.some(
    (f) =>
      f.page === draft.page &&
      f.key === draft.key &&
      f.itemId === draft.itemId &&
      f.choice === draft.choice &&
      f.x < draft.x + draft.w &&
      draft.x < f.x + f.w &&
      f.y < draft.y + draft.h &&
      draft.y < f.y + f.h,
  );
}
