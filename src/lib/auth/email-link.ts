/** Reads what Supabase put after the # when an emailed link sent someone to /auth/callback. */
export function parseEmailLinkHash(hash: string): { accessToken: string; refreshToken: string } | null {
  const params = new URLSearchParams(hash.replace(/^#/, ""));
  const accessToken = params.get("access_token");
  const refreshToken = params.get("refresh_token");
  return accessToken && refreshToken ? { accessToken, refreshToken } : null;
}

/** Where to send someone whose emailed link was expired, already used or incomplete. */
export function failedLinkPath(next: string | null): string {
  return next === "/reset-password" ? "/forgot-password?error=link" : "/login?error=confirm";
}
