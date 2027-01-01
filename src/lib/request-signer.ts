import "server-only";

import { headers } from "next/headers";

/** Where the signer is, for a signing record. Vercel adds the address; the browser names itself. */
export async function signerDetails(): Promise<{ ip: string | undefined; device: string | undefined }> {
  const h = await headers();
  return {
    ip: h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip") || undefined,
    device: h.get("user-agent")?.slice(0, 500) || undefined,
  };
}
