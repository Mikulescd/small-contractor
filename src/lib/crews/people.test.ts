import { describe, expect, it } from "vitest";

import { crewPeople, findTeammateWith, parsePersonKey, phoneKey } from "./people";

const id = "4f000000-0000-4000-a000-000000000001";

describe("parsePersonKey", () => {
  it("reads both kinds", () => {
    expect(parsePersonKey(`user:${id}`)).toEqual({ kind: "user", id });
    expect(parsePersonKey(`worker:${id}`)).toEqual({ kind: "worker", id });
  });
  it("rejects anything else", () => {
    for (const bad of ["", id, "user:", "user:1", `boss:${id}`, `user:${id} `]) expect(parsePersonKey(bad)).toBeNull();
  });
});

describe("phoneKey", () => {
  it("ignores formatting and the leading 1, and needs enough digits", () => {
    expect(phoneKey("+1 (555) 000-0003")).toBe("5550000003");
    expect(phoneKey("555.000.0003")).toBe("5550000003");
    for (const none of ["12", "", null]) expect(phoneKey(none)).toBeNull();
  });
});

describe("findTeammateWith", () => {
  const riley = { name: "Riley", phone: "(555) 999-0000", email: "Riley@Example.com" };
  const blank = { name: "Blank", phone: null, email: null };
  const find = (phone: string, email: string) => findTeammateWith([blank, riley], { phone, email });

  it("matches a phone however it's typed, or an email in any case", () => {
    expect(find("+1 555-999-0000", "")).toEqual({ member: riley, field: "phone" });
    expect(find("", "riley@example.COM")).toEqual({ member: riley, field: "email" });
  });
  it("finds nobody for other details, and blanks never match blanks", () => {
    expect(find("5551112222", "wes@example.com")).toBeNull();
    expect(find("", "")).toBeNull();
  });
});

describe("crewPeople", () => {
  it("lists the team first, then people without a login", () => {
    const people = crewPeople(
      [{ userId: "u", name: "Riley", roleLabel: "Crew", phone: "5559990000" }],
      [{ id: "w", name: "Wes", phone: "5551234567", email: null }],
    );
    expect(people.map((p) => [p.key, p.detail, p.phone])).toEqual([
      ["user:u", "Crew", "5559990000"],
      ["worker:w", "No login", "5551234567"],
    ]);
  });
});
