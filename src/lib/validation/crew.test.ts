import { describe, expect, it } from "vitest";

import { crewNameSchema } from "./crew";

describe("crewNameSchema", () => {
  it("trims the name (the database refuses untrimmed ones)", () => {
    expect(crewNameSchema.parse({ name: "  Crew A " })).toEqual({ name: "Crew A" });
  });
  it("rejects blank and very long names", () => {
    expect(crewNameSchema.safeParse({ name: "   " }).success).toBe(false);
    expect(crewNameSchema.safeParse({ name: "x".repeat(61) }).success).toBe(false);
  });
});
