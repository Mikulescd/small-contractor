export const NOTICE_KINDS = [
  "scheduled",
  "changed",
  "cancelled",
  "reminder",
  "text_crew",
  "text_leaders",
  "choose_tier",
  "sign_agreement",
  "countersign",
  "agreement_signed",
  "agreement_declined",
] as const;
export type NoticeKind = (typeof NOTICE_KINDS)[number];

export const NOTICE_LABELS: Record<NoticeKind, string> = {
  scheduled: "Scheduled",
  changed: "Changed",
  cancelled: "Cancelled",
  reminder: "Reminder",
  text_crew: "Text your crew",
  text_leaders: "Text the sales rep and crew leader",
  choose_tier: "Choose a sales rep's tier",
  sign_agreement: "Agreement to sign",
  countersign: "Agreement for an owner to sign",
  agreement_signed: "Agreement signed",
  agreement_declined: "Agreement declined",
};

export function isNoticeKind(value: string): value is NoticeKind {
  return (NOTICE_KINDS as readonly string[]).includes(value);
}

/** Turns one kind on or off, keeping the usual order. */
export function withKind(kinds: readonly NoticeKind[], kind: NoticeKind, on: boolean): NoticeKind[] {
  return NOTICE_KINDS.filter((k) => (k === kind ? on : kinds.includes(k)));
}
