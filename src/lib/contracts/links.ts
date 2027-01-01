/** Links for customers: to sign a contract, and to download the signed copy (migration 0035). */

export function contractSignUrl(origin: string, token: string): string {
  return `${origin}/sign/contract/${token}`;
}

export function contractCopyUrl(origin: string, token: string): string {
  return `${origin}/sign/copy/${token}`;
}

const firstName = (name: string | null) => name?.trim().split(/\s+/)[0] || "";

type Message = { url: string; title: string; companyName: string; ownerName: string | null; senderName: string | null; until: string };

/** The text message for an owner's signing link. */
export function signLinkText({ url, title, companyName, ownerName, until }: Message): string {
  const hi = firstName(ownerName) ? `Hi ${firstName(ownerName)}, please` : "Please";
  return `${hi} review and sign your ${title} with ${companyName}: ${url} The link works until ${until}.`;
}

export function signLinkEmail({ url, title, companyName, ownerName, senderName, until }: Message) {
  const hi = firstName(ownerName) ? `Hi ${firstName(ownerName)},` : "Hello,";
  return {
    subject: `Please sign your ${title}`,
    body: [
      hi,
      "",
      `Please review and sign your ${title} with ${companyName} here:`,
      url,
      "",
      `The link works until ${until}.`,
      "",
      "Thank you,",
      ...(senderName?.trim() ? [senderName.trim()] : []),
      companyName,
    ].join("\n"),
  };
}

/** The email with a download link for the signed copy. */
export function copyLinkEmail({ url, title, companyName, ownerName, senderName, until }: Message) {
  const hi = firstName(ownerName) ? `Hi ${firstName(ownerName)},` : "Hello,";
  return {
    subject: `Your signed ${title}`,
    body: [
      hi,
      "",
      `Thank you for choosing ${companyName}. Your signed ${title} is ready to download here:`,
      url,
      "",
      `The link works until ${until}. Please save a copy for your records.`,
      "",
      "Thank you,",
      ...(senderName?.trim() ? [senderName.trim()] : []),
      companyName,
    ].join("\n"),
  };
}

/** A mailto: link that opens the sender's own email app with the message filled in. */
export function mailtoHref(to: string[], subject: string, body: string): string {
  return `mailto:${to.map(encodeURIComponent).join(",")}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}
