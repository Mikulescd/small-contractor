import { describe, expect, it } from "vitest";

import { changeRoleSchema, inviteSchema, memberPhoneSchema } from "./team";

describe("inviteSchema", () => {
  it("normalizes the email (the database stores it lowercase)", () => {
    expect(inviteSchema.parse({ email: "  Pat.Crew@Example.COM ", phone: "", role: "crew" })).toEqual({
      email: "pat.crew@example.com",
      phone: "",
      role: "crew",
    });
  });
  it("rejects a bad email and an unknown role", () => {
    const r = inviteSchema.safeParse({ email: "nope", phone: "", role: "boss" });
    expect(r.error?.issues.map((i) => i.path[0])).toEqual(["email", "role"]);
  });
});

describe("changeRoleSchema", () => {
  it("needs a membership id", () => {
    expect(changeRoleSchema.safeParse({ membershipId: "x", role: "sales" }).success).toBe(false);
  });
});

describe("memberPhoneSchema", () => {
  it("accepts a number or blank, not something too short to call", () => {
    expect(memberPhoneSchema.parse({ phone: " 555 123 4567 " })).toEqual({ phone: "555 123 4567" });
    expect(memberPhoneSchema.safeParse({ phone: "" }).success).toBe(true);
    expect(memberPhoneSchema.safeParse({ phone: "123" }).success).toBe(false);
  });
});
