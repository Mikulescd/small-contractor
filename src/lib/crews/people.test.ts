import { describe, expect, it } from "vitest";

import { crewPeople, parsePersonKey } from "./people";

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
