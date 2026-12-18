import { describe, expect, it } from "vitest";

import { failedLinkPath, parseEmailLinkHash } from "./email-link";

describe("parseEmailLinkHash", () => {
  it("reads the tokens", () => {
    expect(parseEmailLinkHash("#access_token=a.b.c&expires_in=3600&refresh_token=r1&type=recovery")).toEqual({
      accessToken: "a.b.c",
      refreshToken: "r1",
    });
  });
  it("returns null for errors and incomplete links", () => {
    expect(parseEmailLinkHash("#error=access_denied&error_code=otp_expired")).toBeNull();
    expect(parseEmailLinkHash("#access_token=a.b.c")).toBeNull();
    expect(parseEmailLinkHash("")).toBeNull();
  });
});

it("sends failed links back to the right page", () => {
  expect(failedLinkPath("/reset-password")).toBe("/forgot-password?error=link");
  expect(failedLinkPath("/onboarding")).toBe("/login?error=confirm");
  expect(failedLinkPath(null)).toBe("/login?error=confirm");
});
