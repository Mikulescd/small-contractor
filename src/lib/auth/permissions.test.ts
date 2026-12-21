import { describe, expect, it } from "vitest";

import { fixedPermissions, hasSwitch, SWITCHABLE_ROLES } from "./permissions";

const allowed = (role: Parameters<typeof fixedPermissions>[0]) =>
  fixedPermissions(role)
    .filter((p) => p.allowed)
    .map((p) => p.label)
    .join("\n");

it("only admins and office can be given sales settings, and only admins credentials", () => {
  expect(SWITCHABLE_ROLES.filter((r) => hasSwitch(r, "manage_sales"))).toEqual(["admin", "office"]);
  expect(SWITCHABLE_ROLES.filter((r) => hasSwitch(r, "manage_credentials"))).toEqual(["admin"]);
  const never = (role: "sales" | "admin") => fixedPermissions(role).filter((p) => !p.allowed).map((p) => p.label);
  expect(never("sales").join()).toMatch(/sales settings.*credentials/);
  expect(never("admin").join()).not.toMatch(/sales settings|credentials/);
});

describe("fixedPermissions", () => {
  it("owners can do everything", () => {
    expect(fixedPermissions("owner").every((p) => p.allowed)).toBe(true);
  });
  it("admins manage the team but not permissions", () => {
    expect(allowed("admin")).toMatch(/Invite, remove/);
    expect(allowed("admin")).not.toMatch(/Change these permissions/);
  });
  it("sales and office edit jobs but don't manage the team", () => {
    for (const role of ["sales", "office"] as const) {
      expect(allowed(role)).toMatch(/Create, edit, assign and delete jobs/);
      expect(allowed(role)).not.toMatch(/Invite/);
    }
  });
  it("crew is limited to assigned jobs", () => {
    expect(allowed("crew")).toMatch(/See jobs assigned to them/);
    expect(allowed("crew")).not.toMatch(/Create, edit|Invite|any job/);
  });
});
