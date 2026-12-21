import { describe, expect, it } from "vitest";

import { salesTierSchema } from "@/lib/validation/sales";

import { formatRate, parseRate, rateInput, tierLabel } from "./rates";

describe("commission rates", () => {
  it("reads percentages exactly", () => {
    const cases: [string, number][] = [
      ["10", 1000],
      ["12.5", 1250],
      [" 12.55 % ", 1255],
      [".5", 50],
      ["0.01", 1],
      ["100", 10000],
      ["8.05", 805],
    ];
    for (const [text, rate] of cases) expect(parseRate(text), text).toBe(rate);
  });
  it("refuses anything else", () => {
    for (const text of ["", ".", "%", "0", "0.00", "100.01", "101", "-5", "12.555", "1,5", "ten", "1e2"]) {
      expect(parseRate(text), text).toBeNull();
    }
  });
  it("survives a round trip through the edit box", () => {
    for (let rate = 1; rate <= 10_000; rate++) expect(parseRate(rateInput(rate))).toBe(rate);
  });
  it("shows them plainly", () => {
    expect(formatRate(1000)).toBe("10%");
    expect(tierLabel({ name: "Tier 2", rateBp: 1250 })).toBe("Tier 2 (12.5%)");
  });
});

it("a tier needs a name and a real rate", () => {
  expect(salesTierSchema.safeParse({ name: "  Tier 1 ", rate: "10" }).data).toEqual({ name: "Tier 1", rate: "10" });
  expect(salesTierSchema.safeParse({ name: " ", rate: "10" }).success).toBe(false);
  expect(salesTierSchema.safeParse({ name: "Tier 1", rate: "0" }).success).toBe(false);
});
