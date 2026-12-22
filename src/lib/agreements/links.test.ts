// @vitest-environment node
import { describe, expect, it } from "vitest";

import { hashLinkToken, LINK_TOKEN, linkEmail, linkText, newLinkToken, signingUrl } from "./links";

const input = {
  url: "https://example.com/sign/abc",
  title: "Independent Contractor Agreement",
  companyName: "GC Construction",
  repName: "Sam Rep",
  senderName: "Olive Owner",
  until: "Dec 28, 2026, 3:15 PM",
};

describe("signing links", () => {
  it("makes long random codes and stores only the hash", () => {
    const a = newLinkToken();
    const b = newLinkToken();
    expect(a.token).toMatch(LINK_TOKEN);
    expect(a.token).not.toBe(b.token);
    expect(a.hash).toBe(hashLinkToken(a.token));
    // Same as the database's encode(sha256(convert_to('sal-new', 'UTF8')), 'hex').
    expect(hashLinkToken("abc")).toBe("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
    expect(signingUrl("https://example.com", "xyz")).toBe("https://example.com/sign/xyz");
  });

  it("writes the text message", () => {
    expect(linkText(input)).toBe(
      "Hi Sam, please sign your Independent Contractor Agreement with GC Construction: https://example.com/sign/abc The link works until Dec 28, 2026, 3:15 PM.",
    );
    expect(linkText({ ...input, repName: null })).toMatch(/^Please sign your/);
  });

  it("writes the email", () => {
    const email = linkEmail(input);
    expect(email.subject).toBe("Please sign your Independent Contractor Agreement");
    expect(email.body).toContain("Hi Sam,\n\nPlease sign your Independent Contractor Agreement with GC Construction here:\nhttps://example.com/sign/abc");
    expect(email.body).toMatch(/Thank you,\nOlive Owner\nGC Construction$/);
    expect(linkEmail({ ...input, repName: "", senderName: null }).body).toMatch(/^Hello,[\s\S]*Thank you,\nGC Construction$/);
  });
});
