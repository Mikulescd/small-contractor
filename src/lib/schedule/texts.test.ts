import { describe, expect, it } from "vitest";

import type { Crew, CrewPerson } from "@/lib/crews/people";

import {
  DEFAULT_TEXTS,
  fillText,
  groupSmsHref,
  SAMPLE_DETAILS,
  senderColumns,
  senderLabel,
  senderValue,
  textDrafts,
  unknownDetail,
} from "./texts";

describe("wording", () => {
  it("fills in the starting wording", () => {
    expect(fillText(DEFAULT_TEXTS.crew, SAMPLE_DETAILS)).toBe(
      "You're scheduled Monday, January 5. Be at 12 Oak St, Denver, CO by 7:30 AM. Project start date: Monday, January 5. Questions? Contact Chris Riley.",
    );
    expect(unknownDetail(DEFAULT_TEXTS.leaders)).toBeNull();
  });
  it("says when a detail is missing, and ignores capitals", () => {
    const missing = { ...SAMPLE_DETAILS, "start time": null, "sales rep": null };
    expect(fillText("{Start  Time}, {sales rep}", missing)).toBe("time to be confirmed, to be confirmed");
  });
  it("doesn't fill in details inside details", () => {
    expect(fillText("{customer name}", { ...SAMPLE_DETAILS, "customer name": "{sales rep} $&" })).toBe("{sales rep} $&");
  });
  it("finds typos", () => {
    expect(unknownDetail("Hi {custmer name}")).toBe("{custmer name}");
  });
});

describe("textDrafts", () => {
  const person = (key: string, name: string, phone: string | null) => ({ key, name, phone, detail: "", email: null }) as CrewPerson;
  const crew = (id: string, leaderKey: string | null, memberKeys: string[]) =>
    ({ id, name: `Crew ${id}`, retired: false, leaderKey, memberKeys }) as Crew;
  const base = {
    me: { id: "me", role: "office" as const, companyName: "Co" },
    visit: { id: "v", crewId: "a" as string | null, startDate: "2027-01-06", endDate: "2027-01-07", arrivalTime: "07:30" },
    job: { customer: "Jane", address: "12 Oak St", salesRepId: "rep" as string | null, startDate: "2027-01-05", crewIds: ["a", "b"] },
    crews: [crew("a", "user:lead", ["user:lead", "worker:w", "worker:n"]), crew("b", "user:me", ["user:me", "worker:w"])],
    people: [
      person("user:rep", "Sam", "(555) 000-0001"),
      person("user:lead", "Chris", "555-000-0002"),
      person("user:me", "Pat", "555-000-0003"),
      person("worker:w", "Wes", "555-000-0004"),
      person("worker:n", "Nia", null),
    ],
    templates: { leaders: "{scheduled day}|{project start date}|{crew name}|{crew leader}", crew: "{start time}" },
    opened: {},
  };
  const names = (d: { recipients: { name: string }[] }) => d.recipients.map((r) => r.name);

  it("gives the office both texts", () => {
    const [leaders, all] = textDrafts(base);
    expect(names(leaders)).toEqual(["Sam", "Chris"]);
    expect(leaders.body).toBe("Wednesday, January 6|Tuesday, January 5|Crew a|Chris");
    expect(names(all)).toEqual(["Chris", "Wes", "Nia"]);
    expect(all.recipients[2].phone).toBeNull();
    expect(all.body).toBe("7:30 AM");
  });
  it("lists a sales rep who also leads the crew once", () => {
    expect(names(textDrafts({ ...base, job: { ...base.job, salesRepId: "lead" } })[0])).toEqual(["Chris"]);
  });
  it("uses every crew on the job when the visit has none, leaving me out", () => {
    const [leaders, all] = textDrafts({ ...base, visit: { ...base.visit, crewId: null } });
    expect(names(leaders)).toEqual(["Sam", "Chris"]);
    expect(leaders.body).toContain("Crew a and Crew b|Chris and Pat");
    expect(names(all)).toEqual(["Chris", "Wes", "Nia"]);
  });
  it("gives a leader only their own crew's text, and others nothing", () => {
    const lead = textDrafts({ ...base, me: { ...base.me, id: "lead", role: "crew" } });
    expect(lead.map((d) => d.audience)).toEqual(["crew"]);
    expect(names(lead[0])).toEqual(["Wes", "Nia"]);
    expect(textDrafts({ ...base, me: { ...base.me, role: "crew" } })).toEqual([]);
    expect(textDrafts({ ...base, me: { ...base.me, id: "rep", role: "sales" } })).toEqual([]);
  });
});

describe("groupSmsHref", () => {
  it("uses each phone's own form", () => {
    const phones = ["(555) 000-0001", "+44 20 7946 0958"];
    expect(groupSmsHref(phones, "Hi & bye", true)).toBe("sms:/open?addresses=5550000001,+442079460958&body=Hi%20%26%20bye");
    expect(groupSmsHref(phones, "Hi", false)).toBe("sms:5550000001,+442079460958?body=Hi");
    expect(groupSmsHref(["12"], "Hi", false)).toBeNull();
  });
});

describe("who is reminded", () => {
  const members = [
    { userId: "o", name: "Olive", role: "office" as const },
    { userId: "s", name: "Sal", role: "sales" as const },
  ];
  it("falls back to the owners", () => {
    expect(senderLabel("", members)).toBe("Owners");
    expect(senderValue({ text_sender_user_id: "s", text_sender_role: null }, members)).toBe("");
  });
  it("reads people and roles", () => {
    expect(senderValue({ text_sender_user_id: "o", text_sender_role: null }, members)).toBe("user:o");
    expect(senderLabel("user:o", members)).toBe("Olive");
    expect(senderLabel("role:office", members)).toBe("All office staff");
    expect(senderColumns("role:office")).toEqual({ text_sender_user_id: null, text_sender_role: "office" });
    expect(senderColumns("role:crew").text_sender_role).toBeNull();
  });
});
