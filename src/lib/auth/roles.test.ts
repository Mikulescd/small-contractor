import { describe, expect, it } from "vitest";

import { assignableRoles, canManageMember, isAdminRole, isStaffRole } from "./roles";

describe("isStaffRole", () => {
  it("staff roles can edit", () => {
    for (const r of ["owner", "admin", "sales", "office"] as const) expect(isStaffRole(r)).toBe(true);
  });
  it("crew cannot", () => {
    expect(isStaffRole("crew")).toBe(false);
  });
});

describe("team management roles", () => {
  it("only owners and admins manage the team", () => {
    expect(["owner", "admin", "sales", "office", "crew"].filter((r) => isAdminRole(r as never))).toEqual(["owner", "admin"]);
  });
  it("only owners can hand out the owner role", () => {
    expect(assignableRoles("owner")).toEqual(["owner", "admin", "sales", "office", "crew"]);
    expect(assignableRoles("admin")).toEqual(["admin", "sales", "office", "crew"]);
    expect(assignableRoles("sales")).toEqual([]);
  });
  it("admins can't manage owners; nobody manages themselves", () => {
    expect(canManageMember("admin", "sales", false)).toBe(true);
    expect(canManageMember("admin", "owner", false)).toBe(false);
    expect(canManageMember("owner", "owner", false)).toBe(true);
    expect(canManageMember("owner", "sales", true)).toBe(false);
    expect(canManageMember("sales", "crew", false)).toBe(false);
  });
});
