import { describe, expect, it } from "vitest";

import { defaultJobTitle } from "@/lib/jobs/constants";

import { EMPTY_JOB, jobSchema, noteSchema } from "./job";

const contactId = "6f1c0d7e-2b1a-4c3d-9e8f-0a1b2c3d4e5f";

describe("jobSchema", () => {
  it("accepts a minimal job", () => {
    expect(jobSchema.safeParse({ ...EMPTY_JOB, contactId }).success).toBe(true);
  });
  it("requires a contact", () => {
    expect(jobSchema.safeParse({ ...EMPTY_JOB, contactId: "" }).success).toBe(false);
  });
  it("validates money and dates", () => {
    const r = jobSchema.safeParse({ ...EMPTY_JOB, contactId, estimatedValue: "abc", deductible: "1.234", dateOfLoss: "2026-13-40" });
    expect(r.error?.issues.map((i) => i.path[0])).toEqual(["estimatedValue", "deductible", "dateOfLoss"]);
  });
  it("rejects a future date of loss", () => {
    const r = jobSchema.safeParse({ ...EMPTY_JOB, contactId, dateOfLoss: "2999-01-01" });
    expect(r.error?.issues[0]?.message).toMatch(/future/);
  });
});

describe("noteSchema", () => {
  it("rejects blank notes", () => {
    expect(noteSchema.safeParse({ body: "   " }).success).toBe(false);
  });
});

describe("defaultJobTitle", () => {
  it("uses street, then contact name", () => {
    expect(defaultJobTitle("replacement", "12 Oak St", "Alice")).toBe("Replacement – 12 Oak St");
    expect(defaultJobTitle("repair", null, "Alice Smith")).toBe("Repair – Alice Smith");
    expect(defaultJobTitle("gutters", "", "")).toBe("Gutters");
  });
});
