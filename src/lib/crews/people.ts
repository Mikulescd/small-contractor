/**
 * Crews mix two kinds of people: teammates who log in ("user") and people without a login
 * ("worker"). Forms and actions name either one with a key like "user:<uuid>".
 */
export type PersonKey = `user:${string}` | `worker:${string}`;
export type PersonRef = { kind: "user" | "worker"; id: string };

const KEY_RE = /^(user|worker):([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i;

/** Reads a key, or null if it's malformed. */
export function parsePersonKey(key: string): PersonRef | null {
  const m = KEY_RE.exec(key);
  return m ? { kind: m[1] as PersonRef["kind"], id: m[2] } : null;
}

export type CrewWorker = { id: string; name: string; phone: string | null; email: string | null };
export type Crew = {
  id: string;
  name: string;
  retired: boolean;
  memberKeys: PersonKey[];
  leaderKey: PersonKey | null;
};
export type CrewPerson = { key: PersonKey; name: string; detail: string; phone: string | null; email: string | null };

/** Everyone who can be on a crew: the team, then people without a login. */
export function crewPeople(
  members: { userId: string; name: string; roleLabel: string; phone: string | null }[],
  workers: CrewWorker[],
): CrewPerson[] {
  return [
    ...members.map((m) => ({ key: `user:${m.userId}` as const, name: m.name, detail: m.roleLabel, phone: m.phone, email: null })),
    ...workers.map((w) => ({ key: `worker:${w.id}` as const, name: w.name, detail: "No login", phone: w.phone, email: w.email })),
  ];
}
