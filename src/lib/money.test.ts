import { describe, expect, it } from "vitest";

import { centsToInput, formatCents, parseMoneyToCents } from "./money";

describe("parseMoneyToCents", () => {
  it.each([
    ["12500", 1250000],
    ["12,500.50", 1250050],
    ["$12500.5", 1250050],
    [" 0.99 ", 99],
    ["", null],
    ["  ", null],
  ])("%s -> %s", (input, expected) => {
    expect(parseMoneyToCents(input)).toBe(expected);
  });
  it.each(["abc", "12.345", "-5", "1e5", "99999999999"])("rejects %s", (input) => {
    expect(parseMoneyToCents(input)).toBeUndefined();
  });
});

describe("formatCents / centsToInput", () => {
  it("formats", () => {
    expect(formatCents(1250000)).toBe("$12,500");
    expect(formatCents(1250050)).toBe("$12,500.50");
    expect(formatCents(null)).toBe("");
  });
  it("round-trips through the form", () => {
    for (const c of [0, 99, 1250000, 1250050]) expect(parseMoneyToCents(centsToInput(c))).toBe(c);
    expect(centsToInput(null)).toBe("");
  });
});
