import type { UserRole } from "@/lib/auth/types";
import { phoneKey, type Crew, type CrewPerson, type PersonKey } from "@/lib/crews/people";
import { formatClock } from "@/lib/crews/reminders";
import { formatLongDay } from "@/lib/schedule/dates";

/**
 * Tap to text: the app fills in a group text and someone presses Send on their own phone.
 * Pure functions, safe on client and server.
 */
export type TextAudience = "leaders" | "crew";
export const AUDIENCE_LABELS: Record<TextAudience, string> = {
  leaders: "Sales rep and crew leader",
  crew: "Crew members",
};

/** Job details that can go in a message, written as {name}. */
export const TEXT_DETAILS = [
  "customer name",
  "job address",
  "scheduled day",
  "start time",
  "project start date",
  "expected end date",
  "crew name",
  "crew leader",
  "sales rep",
  "company name",
] as const;
export type TextDetail = (typeof TEXT_DETAILS)[number];
export type TextDetails = Record<TextDetail, string | null>;

export const MAX_TEXT_LENGTH = 1000;

/** Starting wording. A company's own wording replaces it (companies.leader_text and crew_text). */
export const DEFAULT_TEXTS: Record<TextAudience, string> = {
  leaders:
    "Reminder: {customer name}, {job address}. {crew name} is scheduled {scheduled day} at {start time}. " +
    "Project start date: {project start date}. Sales rep: {sales rep}. Crew leader: {crew leader}.",
  crew:
    "You're scheduled {scheduled day}. Be at {job address} by {start time}. " +
    "Project start date: {project start date}. Questions? Contact {crew leader}.",
};

export const SAMPLE_DETAILS: TextDetails = {
  "customer name": "Jane Smith",
  "job address": "12 Oak St, Denver, CO",
  "scheduled day": "Monday, January 5",
  "start time": "7:30 AM",
  "project start date": "Monday, January 5",
  "expected end date": "Wednesday, January 7",
  "crew name": "Crew A",
  "crew leader": "Chris Riley",
  "sales rep": "Sam Lee",
  "company name": "Your company",
};

const DETAIL_RE = /\{([^{}]*)\}/g;
const toDetail = (name: string) => TEXT_DETAILS.find((d) => d === name.trim().toLowerCase().replace(/\s+/g, " "));

/** The first {thing} in a message that isn't a job detail, such as a typo. */
export function unknownDetail(template: string): string | null {
  for (const [whole, name] of template.matchAll(DETAIL_RE)) if (!toDetail(name)) return whole;
  return null;
}

/** Fills in the job details. Missing ones read "to be confirmed". */
export function fillText(template: string, details: TextDetails): string {
  return template.replace(DETAIL_RE, (whole, name: string) => {
    const detail = toDetail(name);
    if (!detail) return whole;
    return details[detail] || (detail === "start time" ? "time to be confirmed" : "to be confirmed");
  });
}

export type TextRecipient = { name: string; phone: string | null };
/** The last time someone opened this text. `stale`: the visit was changed after that. */
export type OpenedText = { by: string; at: string; stale: boolean };
export type TextDraft = {
  audience: TextAudience;
  visitId: string;
  recipients: TextRecipient[];
  body: string;
  opened: OpenedText | null;
};

type DraftInput = {
  me: { id: string; role: UserRole; companyName: string };
  visit: { id: string; crewId: string | null; startDate: string; endDate: string; arrivalTime: string | null };
  job: { customer: string | null; address: string | null; salesRepId: string | null; startDate: string; crewIds: string[] };
  crews: Crew[];
  people: CrewPerson[];
  templates: Record<TextAudience, string>;
  opened: Partial<Record<TextAudience, OpenedText>>;
};

/** Owners, admins and office may open any text (same rule as visit_texts_insert in the database). */
export const canTextAnyone = (role: UserRole) => role === "owner" || role === "admin" || role === "office";

/** The texts this person may open for a visit. A crew leader gets only the one to their own crew. */
export function textDrafts({ me, visit, job, crews, people, templates, opened }: DraftInput): TextDraft[] {
  const myKey: PersonKey = `user:${me.id}`;
  const repKey: PersonKey | null = job.salesRepId ? `user:${job.salesRepId}` : null;
  const ids = visit.crewId ? [visit.crewId] : job.crewIds;
  const onVisit = crews.filter((c) => ids.includes(c.id));
  const office = canTextAnyone(me.role);
  const mine = office ? onVisit : onVisit.filter((c) => c.leaderKey === myKey);

  const person = (key: PersonKey | null) => people.find((p) => p.key === key);
  const list = (names: (string | undefined)[]) => [...new Set(names.filter(Boolean))].join(" and ") || null;

  const draft = (audience: TextAudience, visitCrews: Crew[], keys: (PersonKey | null)[]): TextDraft => {
    const seen = new Set<string>();
    const recipients = [...new Set(keys)].flatMap((key) => {
      const p = key === myKey ? undefined : person(key); // you don't text yourself
      if (!p) return [];
      const phone = phoneKey(p.phone);
      if (phone && seen.has(phone)) return [];
      if (phone) seen.add(phone);
      return [{ name: p.name, phone: phone ? p.phone : null }];
    });
    return {
      audience,
      visitId: visit.id,
      recipients,
      body: fillText(templates[audience], {
        "customer name": job.customer,
        "job address": job.address,
        "scheduled day": formatLongDay(visit.startDate),
        "start time": visit.arrivalTime && formatClock(visit.arrivalTime),
        "project start date": formatLongDay(job.startDate),
        "expected end date": formatLongDay(visit.endDate),
        "crew name": list(visitCrews.map((c) => c.name)),
        "crew leader": list(visitCrews.map((c) => person(c.leaderKey)?.name)),
        "sales rep": person(repKey)?.name ?? null,
        "company name": me.companyName,
      }),
      opened: opened[audience] ?? null,
    };
  };

  return [
    ...(office ? [draft("leaders", onVisit, [repKey, ...onVisit.map((c) => c.leaderKey)])] : []),
    ...(mine.length ? [draft("crew", mine, mine.flatMap((c) => c.memberKeys))] : []),
  ];
}

/**
 * Link that opens the phone's messaging app with the numbers and message filled in. iPhones (and
 * Macs) only take several numbers through their own form; everything else uses the standard one.
 */
export function groupSmsHref(phones: string[], body: string, apple: boolean): string | null {
  const numbers = phones.flatMap((p) => {
    const key = phoneKey(p);
    return key ? [p.trim().startsWith("+") ? `+${p.replace(/\D/g, "")}` : key] : [];
  });
  if (numbers.length === 0) return null;
  const text = encodeURIComponent(body);
  return apple ? `sms:/open?addresses=${numbers.join(",")}&body=${text}` : `sms:${numbers.join(",")}?body=${text}`;
}

// ---------------------------------------------------------------------------
// Who is reminded to text the sales rep and crew leader, set on the job
// ---------------------------------------------------------------------------
export const SENDER_ROLES = ["admin", "office"] as const;
export type SenderRole = (typeof SENDER_ROLES)[number];
export const SENDER_ROLE_LABELS: Record<SenderRole, string> = { admin: "All admins", office: "All office staff" };
export const OWNERS_SEND = "Owners";

type Member = { userId: string; name: string; role: UserRole };

/** Teammates who can be picked. */
export const senderMembers = <T extends Member>(members: T[]): T[] => members.filter((m) => canTextAnyone(m.role));

/** Form value: "" (the owners), "role:office" or "user:<uuid>". Someone who can't do it any more counts as "". */
export function senderValue(job: { text_sender_user_id: string | null; text_sender_role: UserRole | null }, members: Member[]): string {
  if (job.text_sender_role) return `role:${job.text_sender_role}`;
  return senderMembers(members).some((m) => m.userId === job.text_sender_user_id) ? `user:${job.text_sender_user_id}` : "";
}

/** Reads a form value back into columns. */
export function senderColumns(value: string): { text_sender_user_id: string | null; text_sender_role: SenderRole | null } {
  const [kind, id] = value.split(":");
  return {
    text_sender_user_id: kind === "user" ? id : null,
    text_sender_role: kind === "role" ? (SENDER_ROLES.find((r) => r === id) ?? null) : null,
  };
}

export function senderLabel(value: string, members: Member[]): string {
  const { text_sender_user_id: userId, text_sender_role: role } = senderColumns(value);
  if (role) return SENDER_ROLE_LABELS[role];
  return members.find((m) => m.userId === userId)?.name ?? OWNERS_SEND;
}
