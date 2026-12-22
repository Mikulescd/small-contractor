import { createHash, randomBytes } from "node:crypto";

/** How a signing link is sent. */
export const LINK_METHODS = ["text", "email"] as const;
export type LinkMethod = (typeof LINK_METHODS)[number];

/** A link's code: 256 random bits, URL-safe. */
export const LINK_TOKEN = /^[A-Za-z0-9_-]{43}$/;

/** SHA-256 hex, the same as the database's encode(sha256(convert_to(token, 'UTF8')), 'hex'). */
export function hashLinkToken(token: string): string {
  return createHash("sha256").update(token, "utf8").digest("hex");
}

/** A fresh link code. Only its hash is stored. */
export function newLinkToken(): { token: string; hash: string } {
  const token = randomBytes(32).toString("base64url");
  return { token, hash: hashLinkToken(token) };
}

export function signingUrl(origin: string, token: string): string {
  return `${origin}/sign/${token}`;
}

export type LinkMessageInput = {
  url: string;
  title: string;
  companyName: string;
  repName: string | null;
  senderName: string | null;
  /** When the link stops working, already written out ("Dec 28, 2026, 3:15 PM"). */
  until: string;
};

const firstName = (name: string | null) => name?.trim().split(/\s+/)[0] || "";

/** The text message: short, link included. */
export function linkText({ url, title, companyName, repName, until }: LinkMessageInput): string {
  const hi = firstName(repName) ? `Hi ${firstName(repName)}, please` : "Please";
  return `${hi} sign your ${title} with ${companyName}: ${url} The link works until ${until}.`;
}

/** The email's subject and message, for the sender to paste into their own email. */
export function linkEmail({ url, title, companyName, repName, senderName, until }: LinkMessageInput): {
  subject: string;
  body: string;
} {
  const hi = firstName(repName) ? `Hi ${firstName(repName)},` : "Hello,";
  return {
    subject: `Please sign your ${title}`,
    body: [
      hi,
      "",
      `Please sign your ${title} with ${companyName} here:`,
      url,
      "",
      `The link works until ${until}. You can also sign it in ContractorCRM.`,
      "",
      "Thank you,",
      ...(senderName?.trim() ? [senderName.trim()] : []),
      companyName,
    ].join("\n"),
  };
}
