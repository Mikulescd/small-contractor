import { describe, expect, it } from "vitest";

import { contactSearchPattern, formatAddress, formatPhone, mapsUrl, smsHref, telHref } from "./format";

describe("formatPhone", () => {
  it.each([
    ["5551234567", "(555) 123-4567"],
    ["1-555-123-4567", "(555) 123-4567"],
    ["(555) 123 4567", "(555) 123-4567"],
    ["555-1234", "555-1234"],
    ["+44 20 7946 0958", "+44 20 7946 0958"],
    [null, ""],
  ])("%s -> %s", (input, expected) => {
    expect(formatPhone(input)).toBe(expected);
  });
});

describe("telHref / smsHref", () => {
  it("strips formatting", () => {
    expect(telHref("(555) 123-4567")).toBe("tel:5551234567");
    expect(smsHref("(555) 123-4567")).toBe("sms:5551234567");
  });
  it("keeps a leading +", () => {
    expect(telHref("+44 20 7946 0958")).toBe("tel:+442079460958");
  });
  it("returns null when there's no real number", () => {
    expect(telHref("")).toBeNull();
    expect(telHref("12")).toBeNull();
  });
});

describe("formatAddress / mapsUrl", () => {
  const a = { street: "12 Oak St", city: "Denver", state: "CO", zip: "80202" };
  it("joins parts and skips blanks", () => {
    expect(formatAddress(a)).toBe("12 Oak St, Denver, CO 80202");
    expect(formatAddress({ street: "12 Oak St", city: null, state: "", zip: null })).toBe("12 Oak St");
  });
  it("encodes the address for Google Maps", () => {
    expect(mapsUrl(a)).toBe("https://www.google.com/maps/search/?api=1&query=12%20Oak%20St%2C%20Denver%2C%20CO%2080202");
  });
});

describe("contactSearchPattern", () => {
  it("lowercases text", () => {
    expect(contactSearchPattern("  Smith ")).toBe("%smith%");
  });
  it("matches phone input on digits only", () => {
    expect(contactSearchPattern("(555) 123-4")).toBe("%5551234%");
  });
  it("treats short numbers and mixed text as text", () => {
    expect(contactSearchPattern("12")).toBe("%12%");
    expect(contactSearchPattern("Unit 5B")).toBe("%unit 5b%");
  });
  it("escapes LIKE wildcards", () => {
    expect(contactSearchPattern("100%_off\\")).toBe("%100\\%\\_off\\\\%");
  });
  it("returns null for blank input", () => {
    expect(contactSearchPattern("   ")).toBeNull();
    expect(contactSearchPattern(undefined)).toBeNull();
  });
});
