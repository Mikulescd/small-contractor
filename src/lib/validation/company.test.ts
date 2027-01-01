import { describe, expect, it } from "vitest";

import { isLogoPath, logoPathFor } from "@/lib/files/logo";

import { companyProfileSchema } from "./company";

const blank = { phone: "", email: "", legalName: "", address: "", licenseNumber: "", warrantyUrl: "" };

describe("companyProfileSchema", () => {
  it("needs a name; everything else is optional", () => {
    expect(companyProfileSchema.safeParse({ ...blank, name: " Summit " }).data?.name).toBe("Summit");
    expect(companyProfileSchema.safeParse({ ...blank, name: "  " }).success).toBe(false);
  });
  it("refuses a bad phone or email", () => {
    expect(companyProfileSchema.safeParse({ ...blank, name: "A", phone: "123" }).success).toBe(false);
    expect(companyProfileSchema.safeParse({ ...blank, name: "A", email: "nope" }).success).toBe(false);
  });
  it("the warranty address must be a web address", () => {
    expect(companyProfileSchema.safeParse({ ...blank, name: "A", warrantyUrl: "https://x.com/w" }).success).toBe(true);
    expect(companyProfileSchema.safeParse({ ...blank, name: "A", warrantyUrl: "x.com/w" }).success).toBe(false);
  });
});

it("logo paths stay inside the company's folder", () => {
  const a = "11111111-1111-4111-8111-111111111111";
  const b = "22222222-2222-4222-8222-222222222222";
  expect(isLogoPath(logoPathFor(a, b, "image/png"), a)).toBe(true);
  expect(isLogoPath(logoPathFor(a, b, "image/jpeg"), a)).toBe(true);
  for (const bad of [logoPathFor(b, a, "image/png"), `${a}/x/${b}.png`, `${a}/../${b}.png`, `${a}/${b}.svg`, a, ""])
    expect(isLogoPath(bad, a), bad).toBe(false);
});
