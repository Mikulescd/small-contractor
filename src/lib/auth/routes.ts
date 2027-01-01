/** Pages anyone can open. Everything else requires a signed-in user. */
const AUTH_PAGES = ["/login", "/signup"];
// Invite links must open for people who aren't signed up yet; signing links (/sign/) work without a sign-in.
// Forgot password stays open to signed-in people too: a failed reset link lands there.
const PUBLIC_PREFIXES = ["/auth/", "/invite/", "/sign/", "/warranty/", "/forgot-password"];

export const HOME_PATH = "/jobs";

/**
 * Only allow redirects to paths on this site ("/jobs"), never to other sites
 * ("//evil.com", "https://evil.com", "/\\evil.com").
 */
export function safeNextPath(next: string | null | undefined, fallback: string = HOME_PATH): string {
  if (!next || !next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\")) {
    return fallback;
  }
  return next;
}

/** Where the proxy should send this request, or null to let it through. */
export function authRedirectFor(pathname: string, search: string, isSignedIn: boolean): string | null {
  const isAuthPage = AUTH_PAGES.includes(pathname);
  const isPublic = isAuthPage || PUBLIC_PREFIXES.some((p) => pathname.startsWith(p));

  if (!isSignedIn && !isPublic) {
    return `/login?next=${encodeURIComponent(pathname + search)}`;
  }
  if (isSignedIn && isAuthPage) {
    return HOME_PATH;
  }
  return null;
}
