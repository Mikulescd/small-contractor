import { describe, expect, it } from "vitest";

import type { ScopeItem } from "@/lib/scope/items";

import { alreadyPlaced, suggestContractFields, type TextItem } from "./suggest";

const item = (n: number, name: string, extra: Partial<ScopeItem> = {}): ScopeItem => ({
  id: `00000000-0000-4000-8000-00000000000${n}`,
  section: "roofing",
  name,
  choices: [],
  numberLabel: null,
  textLabel: null,
  position: n,
  retired: false,
  ...extra,
});
const items = [
  item(1, "Tear off", { numberLabel: "Layers" }),
  item(2, "Roofing material", { choices: ["Shingle", "Tile", "Other"], textLabel: "Brand" }),
  item(3, "Re-deck", { choices: ["Tear off", "Overlay"] }),
  item(4, "Gutters", { choices: ["Full", "Partial"], textLabel: "Details" }),
  item(5, "Siding", { choices: ["Full", "Partial"] }),
  item(6, "Other", { textLabel: "Details" }),
];
const t = (str: string, x: number, y: number, w: number, h = 0.009): TextItem => ({ str, x, y, w, h });
const C = "\u20DD";
const keys = (out: ReturnType<typeof suggestContractFields>) =>
  out.map((f) => [f.key, f.itemId?.slice(-1) ?? null, f.choice ?? null].filter(Boolean).join(" "));

describe("labels", () => {
  it("puts a box after each known label, up to the next label", () => {
    const out = suggestContractFields([[t("Owner Phone:", 0.02, 0.1, 0.09), t("Owner Email:", 0.44, 0.1, 0.09), t("Claim #:", 0.02, 0.12, 0.05)]], items);
    expect(keys(out)).toEqual(["owner1_phone", "owner1_email", "claim_number"]);
    const phone = out[0]!;
    expect(phone.x).toBeGreaterThan(0.11);
    expect(phone.x + phone.w).toBeLessThan(0.44);
  });
  it("fills a ____ blank after a label", () => {
    const [box] = suggestContractFields([[t("By: ____________________", 0.02, 0.5, 0.24)]], items);
    expect(box!.key).toBe("company_signature");
    expect(box!.x).toBeCloseTo(0.02 + (0.24 / 24) * 4, 3);
  });
  it("the second owner label on a line is Owner 2's, and dates follow the signer before them", () => {
    const out = suggestContractFields(
      [[t("Owner Name:", 0.02, 0.8, 0.08), t("Date:", 0.32, 0.8, 0.03), t("Owner Name:", 0.44, 0.8, 0.08), t("Date:", 0.79, 0.8, 0.03)]],
      items,
    );
    expect(keys(out)).toEqual(["owner1_name", "owner1_date", "owner2_name", "owner2_date"]);
  });
  it("a date on its own line belongs to the signature just below", () => {
    const out = suggestContractFields([[t("Date:", 0.1, 0.34, 0.04), t("Owner's Signature:", 0.1, 0.365, 0.15)]], items);
    expect(keys(out)).toEqual(["owner1_date", "owner1_signature"]);
  });
  it("initials go to the left of their label, leaving room for the warranty address", () => {
    const out = suggestContractFields([[t("Warranty found at", 0.02, 0.63, 0.2), t("Initials.", 0.59, 0.63, 0.05)]], items);
    const [url, initials] = out;
    expect(keys(out)).toEqual(["warranty_url", "owner1_initials"]);
    expect(initials!.x + initials!.w).toBeLessThanOrEqual(0.59);
    expect(url!.x + url!.w).toBeLessThanOrEqual(initials!.x + 0.001);
  });
  it("leaves cancellation forms for the customer to sign later", () => {
    const out = suggestContractFields([[t("I HEREBY CANCEL THIS TRANSACTION", 0.1, 0.3, 0.5), t("Owner Signature", 0.1, 0.4, 0.13)]], items);
    expect(out).toEqual([]);
  });
  it("a signature box doesn't reach into the line above", () => {
    const [, sig] = suggestContractFields([[t("Owner Name:", 0.02, 0.8, 0.08), t("Owner Signature:", 0.02, 0.83, 0.1)]], items);
    expect(sig!.key).toBe("owner1_signature");
    expect(sig!.y).toBeGreaterThanOrEqual(0.809);
  });
  it("amounts go after the $ on their line", () => {
    const out = suggestContractFields([[t("UPGRADES", 0.05, 0.54, 0.07), t("$", 0.61, 0.54, 0.007)]], items);
    expect(keys(out)).toEqual(["upgrades"]);
    expect(out[0]!.x).toBeGreaterThan(0.617);
  });
});

describe("circles", () => {
  it("marks an item and places a box for its answers", () => {
    const out = suggestContractFields([[t(C, 0.054, 0.31, 0.013), t("TEAR OFF (# of layers)", 0.069, 0.31, 0.127)]], items);
    expect(keys(out)).toEqual(["scope_mark 1", "scope_number 1"]);
  });
  it("marks choices of the item the line is about, even split across one run of text", () => {
    const out = suggestContractFields(
      [[t(C, 0.48, 0.31, 0.013), t("GUTTERS", 0.496, 0.31, 0.062), t(`${C} FULL ${C} PARTIAL`, 0.566, 0.31, 0.106)]],
      items,
    );
    expect(keys(out)).toEqual(["scope_mark 4", "scope_choice 4 Full", "scope_choice 4 Partial"]);
  });
  it("a choice two items share is left alone without an item on the line", () => {
    expect(suggestContractFields([[t(C, 0.5, 0.32, 0.013), t("DOWNS", 0.51, 0.32, 0.05), t(`${C} FULL`, 0.57, 0.32, 0.05)]], items)).toEqual([]);
  });
  it("prefers an item named exactly that, and matches choices ignoring spaces", () => {
    const out = suggestContractFields(
      [[t("RE-DECK TYPE", 0.069, 0.44, 0.09), t(`${C} TEAROFF`, 0.168, 0.44, 0.064), t(C, 0.48, 0.46, 0.013), t("OTHER", 0.496, 0.46, 0.047)]],
      items,
    );
    expect(keys(out)).toEqual(["scope_choice 3 Tear off", "scope_mark 6", "scope_text 6"]);
  });
  it("marks the deductible timing", () => {
    const out = suggestContractFields(
      [[t("DEDUCTIBLE (paid", 0.05, 0.53, 0.16), t(C, 0.228, 0.53, 0.013), t("on signing", 0.244, 0.53, 0.055), t(C, 0.302, 0.53, 0.013), t("on commencement)", 0.318, 0.53, 0.15)]],
      items,
    );
    expect(keys(out)).toEqual(["deductible_signing", "deductible_commencement"]);
  });
});

it("knows a box that's already there", () => {
  const [draft] = suggestContractFields([[t("Claim #:", 0.02, 0.12, 0.05)]], items);
  expect(alreadyPlaced([{ ...draft!, id: "a" }], draft!)).toBe(true);
  expect(alreadyPlaced([{ ...draft!, id: "a", page: 1 }], draft!)).toBe(false);
});
