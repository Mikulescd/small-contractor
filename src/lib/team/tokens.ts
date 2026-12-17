import { createHash, randomBytes } from "node:crypto";

/** SHA-256 hex of the token, the same as the database's encode(sha256(convert_to(token, 'UTF8')), 'hex'). */
export function hashInviteToken(token: string): string {
  return createHash("sha256").update(token, "utf8").digest("hex");
}

/** A fresh, unguessable invite token (256 bits, URL-safe). Only its hash is stored. */
export function newInviteToken(): { token: string; hash: string } {
  const token = randomBytes(32).toString("base64url");
  return { token, hash: hashInviteToken(token) };
}

export function inviteUrl(origin: string, token: string): string {
  return `${origin}/invite/${token}`;
}
