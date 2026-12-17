import { describe, expect, it } from "vitest";

import { hashInviteToken, inviteUrl, newInviteToken } from "./tokens";

describe("invite tokens", () => {
  it("hashes like the database does (sha256 hex of UTF-8)", () => {
    // select encode(sha256(convert_to('abc', 'UTF8')), 'hex')
    expect(hashInviteToken("abc")).toBe("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
  });
  it("makes long, URL-safe, unique tokens whose hash matches", () => {
    const a = newInviteToken();
    const b = newInviteToken();
    expect(a.token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(a.token).not.toBe(b.token);
    expect(a.hash).toBe(hashInviteToken(a.token));
    expect(a.hash).toMatch(/^[0-9a-f]{64}$/);
  });
  it("builds the link", () => {
    expect(inviteUrl("https://app.example", "t0k")).toBe("https://app.example/invite/t0k");
  });
});
