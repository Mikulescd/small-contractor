import { describe, expect, it } from "vitest";

import { friendlyAuthError } from "./errors";

describe("friendlyAuthError", () => {
  it("maps known codes", () => {
    expect(friendlyAuthError({ code: "invalid_credentials" })).toMatch(/incorrect/);
    expect(friendlyAuthError({ code: "user_already_exists" })).toMatch(/already exists/);
    expect(
      friendlyAuthError({ code: "same_password", message: "New password should be different from the old password." }),
    ).toMatch(/already your password/);
    expect(friendlyAuthError({ message: "Email not confirmed" })).toMatch(/confirm your email/);
  });
  it("never leaks raw messages", () => {
    expect(friendlyAuthError({ message: "pq: relation does not exist" })).toBe("Something went wrong. Please try again.");
  });
});
