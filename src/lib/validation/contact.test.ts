import { describe, expect, it } from "vitest";

import { EMPTY_CONTACT, contactSchema, newContactSchema, propertySchema } from "./contact";

const base = { ...EMPTY_CONTACT };

describe("contactSchema", () => {
  it("person needs a first or last name", () => {
    const r = contactSchema.safeParse(base);
    expect(r.success).toBe(false);
    expect(r.error?.issues[0]).toMatchObject({ path: ["firstName"], message: "Enter a first or last name" });
    expect(contactSchema.safeParse({ ...base, lastName: "Smith" }).success).toBe(true);
  });
  it("business needs a business name", () => {
    const r = contactSchema.safeParse({ ...base, kind: "business", firstName: "Pat" });
    expect(r.error?.issues[0]?.path).toEqual(["businessName"]);
  });
  it("email and phone are optional but validated", () => {
    expect(contactSchema.safeParse({ ...base, firstName: "Pat", email: "", phone: "" }).success).toBe(true);
    const r = contactSchema.safeParse({ ...base, firstName: "Pat", email: "nope", phone: "12" });
    expect(r.error?.issues.map((i) => i.path[0])).toEqual(["email", "phone"]);
  });
  it("normalizes email", () => {
    expect(contactSchema.parse({ ...base, firstName: "Pat", email: " Pat@Example.com " }).email).toBe("pat@example.com");
  });
});

describe("propertySchema", () => {
  it("requires street", () => {
    expect(propertySchema.safeParse({ street: " ", city: "", state: "", zip: "" }).success).toBe(false);
  });
});

describe("newContactSchema", () => {
  const contact = { ...base, firstName: "Pat" };
  it("address is optional", () => {
    expect(newContactSchema.safeParse({ contact, address: { street: "", city: "", state: "", zip: "" } }).success).toBe(true);
  });
  it("partial address needs a street", () => {
    const r = newContactSchema.safeParse({ contact, address: { street: "", city: "Denver", state: "", zip: "" } });
    expect(r.error?.issues[0]?.path).toEqual(["address", "street"]);
  });
});
