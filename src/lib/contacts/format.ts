/** Display helpers for contacts and addresses. Pure functions, safe on client and server. */

export function digitsOnly(phone: string | null | undefined): string {
  return (phone ?? "").replace(/\D/g, "");
}

/** Pretty-print US numbers ("5551234567" → "(555) 123-4567"); leave others as entered. */
export function formatPhone(phone: string | null | undefined): string {
  const raw = (phone ?? "").trim();
  const d = digitsOnly(raw);
  const ten = d.length === 11 && d.startsWith("1") ? d.slice(1) : d;
  if (ten.length === 10) return `(${ten.slice(0, 3)}) ${ten.slice(3, 6)}-${ten.slice(6)}`;
  return raw;
}

export function telHref(phone: string | null | undefined): string | null {
  const d = digitsOnly(phone);
  if (d.length < 7) return null;
  return `tel:${(phone ?? "").trim().startsWith("+") ? "+" : ""}${d}`;
}

export function smsHref(phone: string | null | undefined): string | null {
  const tel = telHref(phone);
  return tel ? tel.replace(/^tel:/, "sms:") : null;
}

type Address = { street: string; city?: string | null; state?: string | null; zip?: string | null };

/** "12 Oak St, Denver, CO 80202" */
export function formatAddress(a: Address): string {
  const stateZip = [a.state, a.zip].filter(Boolean).join(" ");
  return [a.street, a.city, stateZip].filter(Boolean).join(", ");
}

/** Opens the address in Google Maps (app on phones, website on desktop). */
export function mapsUrl(a: Address): string {
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(formatAddress(a))}`;
}

/**
 * Turn what the user typed into an ILIKE pattern for contacts.search_text.
 * Phone-looking input matches on digits only; text is lowercased.
 * LIKE wildcards typed by the user are escaped. Returns null for empty input.
 */
export function contactSearchPattern(query: string | null | undefined): string | null {
  const q = (query ?? "").trim();
  if (!q) return null;
  const looksLikePhone = /^[\d\s().+-]+$/.test(q) && digitsOnly(q).length >= 3;
  const term = looksLikePhone ? digitsOnly(q) : q.toLowerCase();
  const escaped = term.replace(/[\\%_]/g, (c) => `\\${c}`);
  return `%${escaped}%`;
}
