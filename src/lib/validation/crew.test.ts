import { describe, expect, it } from "vitest";

import { crewNameSchema, crewWorkerSchema } from "./crew";

describe("crewNameSchema", () => {
  it("trims the name (the database refuses untrimmed ones)", () => {
    expect(crewNameSchema.parse({ name: "  Crew A " })).toEqual({ name: "Crew A" });
  });
  it("rejects blank and very long names", () => {
    expect(crewNameSchema.safeParse({ name: "   " }).success).toBe(false);
    expect(crewNameSchema.safeParse({ name: "x".repeat(61) }).success).toBe(false);
  });
});

describe("crewWorkerSchema", () => {
  it("needs a phone or an email, not both", () => {
    expect(crewWorkerSchema.safeParse({ name: "Wes", phone: "555 123 4567", email: "" }).success).toBe(true);
    expect(crewWorkerSchema.parse({ name: " Wes ", phone: "", email: "Wes@Example.com" })).toEqual({
      name: "Wes",
      phone: "",
      email: "wes@example.com",
    });
    expect(crewWorkerSchema.safeParse({ name: "Wes", phone: "", email: "" }).error?.issues[0].path).toEqual(["phone"]);
  });
  it("needs a name", () => {
    expect(crewWorkerSchema.safeParse({ name: " ", phone: "5551234567", email: "" }).success).toBe(false);
  });
});
