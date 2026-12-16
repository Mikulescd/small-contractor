import { describe, expect, it } from "vitest";

import { loginSchema, onboardingSchema, signupSchema } from "./auth";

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
    const r = signupSchema.safeParse({ fullName: "Pat", email: "p@example.com", password: "short" });
    expect(r.success).toBe(false);
    expect(r.error?.issues[0]?.message).toMatch(/at least 8/);
  });
  it("trims name", () => {
    const r = signupSchema.parse({ fullName: "  Pat Smith ", email: "p@example.com", password: "longenough" });
    expect(r.fullName).toBe("Pat Smith");
  });
});

describe("onboardingSchema", () => {
  it("rejects blank company name", () => {
    expect(onboardingSchema.safeParse({ companyName: "   ", fullName: "Pat" }).success).toBe(false);
  });
});
