import { describe, expect, it } from "vitest";

import { authRedirectFor, safeNextPath } from "./routes";

describe("safeNextPath", () => {
  it.each([
    ["/contacts?q=smith", "/contacts?q=smith"],
    [null, "/jobs"],
    ["", "/jobs"],
    ["https://evil.com", "/jobs"],
    ["//evil.com", "/jobs"],
    ["/\\evil.com", "/jobs"],
    ["jobs", "/jobs"],
  ])("%s -> %s", (input, expected) => {
    expect(safeNextPath(input)).toBe(expected);
  });
});

describe("authRedirectFor", () => {
  it("sends signed-out users to login, remembering where they were going", () => {
    expect(authRedirectFor("/contacts", "?q=a", false)).toBe("/login?next=%2Fcontacts%3Fq%3Da");
  });
  it("lets signed-out users open login, signup and auth callbacks", () => {
    expect(authRedirectFor("/login", "", false)).toBeNull();
    expect(authRedirectFor("/signup", "", false)).toBeNull();
    expect(authRedirectFor("/auth/confirm", "?code=x", false)).toBeNull();
    expect(authRedirectFor("/invite/abc123", "", false)).toBeNull();
    expect(authRedirectFor("/sign/abc123", "", false)).toBeNull();
    expect(authRedirectFor("/warranty/gc-construction", "", false)).toBeNull();
    expect(authRedirectFor("/forgot-password", "", false)).toBeNull();
    expect(authRedirectFor("/reset-password", "", false)).toBe("/login?next=%2Freset-password");
  });
  it("sends signed-in users away from login/signup", () => {
    expect(authRedirectFor("/login", "", true)).toBe("/jobs");
    expect(authRedirectFor("/signup", "", true)).toBe("/jobs");
  });
  it("lets signed-in users through everywhere else", () => {
    expect(authRedirectFor("/jobs", "", true)).toBeNull();
    expect(authRedirectFor("/onboarding", "", true)).toBeNull();
  });
});
