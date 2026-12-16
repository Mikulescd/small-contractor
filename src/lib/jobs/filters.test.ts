import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/server", () => ({}));
vi.mock("@/lib/auth/session", () => ({}));

const { parseJobFilters } = await import("./queries");

describe("parseJobFilters", () => {
  const stage = "6f1c0d7e-2b1a-4c3d-9e8f-0a1b2c3d4e5f";
  it("keeps valid filters", () => {
    expect(parseJobFilters({ q: " oak ", stage, type: "repair", owner: "none", kind: "insurance" })).toEqual({
      q: "oak",
      stage,
      type: "repair",
      owner: "none",
      kind: "insurance",
    });
  });
  it("drops malformed values", () => {
    expect(parseJobFilters({ stage: "x", type: "boat", owner: "'; drop", kind: "maybe", q: ["a", "b"] })).toEqual({
      q: undefined,
      stage: undefined,
      type: undefined,
      owner: undefined,
      kind: undefined,
    });
  });
});
