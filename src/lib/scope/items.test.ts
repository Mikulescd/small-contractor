import { describe, expect, it } from "vitest";

import { answerSummary, choicesProblem, parseChoices, STANDARD_SCOPE } from "./items";

describe("scope choices", () => {
  it("splits on commas and drops blanks", () => {
    expect(parseChoices(" Shingle, Tile ,,  Metal  roof ")).toEqual(["Shingle", "Tile", "Metal roof"]);
    expect(parseChoices("")).toEqual([]);
  });
  it("refuses repeats, long choices and too many", () => {
    expect(choicesProblem(["Full", "Partial"])).toBeNull();
    expect(choicesProblem(["Full", "full"])).toMatch(/once/);
    expect(choicesProblem(["x".repeat(41)])).toMatch(/40/);
    expect(choicesProblem(Array.from({ length: 11 }, (_, i) => `C${i}`))).toMatch(/10/);
  });
});

it("summarizes a job's answer", () => {
  const item = { numberLabel: "Layers", textLabel: "Brand" };
  expect(answerSummary(item, { itemId: "a", choice: "Shingle", amount: 2, detail: "Owens Corning" })).toBe(
    "Shingle · Layers: 2 · Brand: Owens Corning",
  );
  expect(answerSummary({ numberLabel: null, textLabel: null }, { itemId: "a", choice: null, amount: 3, detail: "x" })).toBe("");
});

it("the standard list fits the database's rules", () => {
  const names = STANDARD_SCOPE.map((s) => s.name.toLowerCase());
  expect(new Set(names).size).toBe(names.length);
  for (const s of STANDARD_SCOPE) {
    expect(s.name.length).toBeLessThanOrEqual(80);
    expect(choicesProblem(s.choices ?? [])).toBeNull();
    for (const label of [s.numberLabel, s.textLabel]) if (label) expect(label.length).toBeLessThanOrEqual(40);
  }
});
