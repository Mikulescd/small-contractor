import { describe, expect, it } from "vitest";

import { loginSchema, newPasswordSchema, onboardingSchema, signupSchema } from "./auth";

describe("loginSchema", () => {
  it("normalizes email", () => {
    const r = loginSchema.parse({ email: "  Owner@Example.COM ", password: "x" });
    expect(r.email).toBe("owner@example.com");
  });
  it("rejects bad email and empty password", () => {
    const r = loginSchema.safeParse({ email: "nope", password: "" });
    expect(r.success).toBe(false);
    expect(r.error?.issues.map((i) => i.path[0])).toEqual(["email", "password"]);
  });
});

describe("signupSchema", () => {
  it("requires 8+ character password", () => {
    const r = signupSchema.safeParse({ fullName: "Pat", email: "p@example.com", password: "short", confirmPassword: "short" });
    expect(r.success).toBe(false);
    expect(r.error?.issues[0]?.message).toMatch(/at least 8/);
  });
  it("trims name", () => {
    const r = signupSchema.parse({ fullName: "  Pat Smith ", email: "p@example.com", password: "longenough", confirmPassword: "longenough" });
    expect(r.fullName).toBe("Pat Smith");
  });
});

describe("signupSchema password confirmation", () => {
  const base = { fullName: "Pat", email: "p@example.com", password: "longenough" };
  const issues = (input: object) =>
    signupSchema.safeParse(input).error?.issues.map((i) => `${String(i.path[0])}: ${i.message}`) ?? [];

  it("requires the password a second time", () => {
    expect(issues({ ...base, confirmPassword: "" })).toEqual(["confirmPassword: Enter your password again"]);
  });
  it("rejects a mismatch, even alongside other errors", () => {
    expect(issues({ ...base, confirmPassword: "longenougH" })).toEqual(["confirmPassword: Passwords don't match"]);
    expect(issues({ ...base, fullName: " ", confirmPassword: "different" })).toEqual([
      "fullName: Enter your name",
      "confirmPassword: Passwords don't match",
    ]);
  });
  it("accepts matching passwords", () => {
    expect(signupSchema.safeParse({ ...base, confirmPassword: "longenough" }).success).toBe(true);
  });
});

describe("newPasswordSchema", () => {
  it("has the same length and match rules as signup", () => {
    const ok = (password: string, confirmPassword: string) =>
      newPasswordSchema.safeParse({ password, confirmPassword }).success;
    expect(ok("short", "short")).toBe(false);
    expect(ok("longenough", "different1")).toBe(false);
    expect(ok("longenough", "longenough")).toBe(true);
  });
});

describe("onboardingSchema", () => {
  it("rejects blank company name", () => {
    expect(onboardingSchema.safeParse({ companyName: "   ", fullName: "Pat" }).success).toBe(false);
  });
});
