import { describe, expect, it } from "vitest";

import { inviteErrorMessage } from "./errors";

describe("inviteErrorMessage", () => {
  it("maps the database's invitation codes", () => {
    expect(inviteErrorMessage({ code: "IV410" })).toMatch(/expired/);
    expect(inviteErrorMessage({ code: "IV403" })).toMatch(/different email/);
    expect(inviteErrorMessage({ code: "IV409", message: "Already in another company" })).toBe(
      "This email already belongs to another company.",
    );
    expect(inviteErrorMessage({ code: "IV409", message: "Already a member of this company" })).toBe(
      "That person is already on your team.",
    );
  });
  it("falls back to a generic message", () => {
    expect(inviteErrorMessage({ code: "XX000" })).toMatch(/try again/);
    expect(inviteErrorMessage(null)).toMatch(/try again/);
  });
});
