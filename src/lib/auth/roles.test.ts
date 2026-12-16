import { describe, expect, it } from "vitest";

import { isStaffRole } from "./roles";

describe("isStaffRole", () => {
  it("staff roles can edit", () => {
    for (const r of ["owner", "admin", "sales", "office"] as const) expect(isStaffRole(r)).toBe(true);
  });
  it("crew cannot", () => {
    expect(isStaffRole("crew")).toBe(false);
  });
});
