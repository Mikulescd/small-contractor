import { expect, it } from "vitest";

import { isWarrantyPath, isWarrantySlug, suggestWarrantySlug, warrantyPathFor, warrantyPageUrl } from "./warranty";

it("warranty files stay inside the company's folder", () => {
  const a = "11111111-1111-4111-8111-111111111111";
  const b = "22222222-2222-4222-8222-222222222222";
  expect(isWarrantyPath(warrantyPathFor(a, b), a)).toBe(true);
  for (const bad of [warrantyPathFor(b, a), `${a}/${b}.png`, `${a}/x/${b}.pdf`, `${a}/../${b}.pdf`, a, ""])
    expect(isWarrantyPath(bad, a), bad).toBe(false);
});

it("page addresses are short, lowercase and dashed", () => {
  for (const ok of ["gc-construction", "abc", "roof2027", "a".repeat(50)]) expect(isWarrantySlug(ok), ok).toBe(true);
  for (const bad of ["ab", "-abc", "abc-", "a--b", "Abc", "a b c", "a_bc", "a".repeat(51), "abc/def"])
    expect(isWarrantySlug(bad), bad).toBe(false);
});

it("suggests an address from the company name", () => {
  expect(suggestWarrantySlug("Goff's Consulting, LLC")).toBe("goffs-consulting-llc");
  expect(suggestWarrantySlug("  GC Construction!! ")).toBe("gc-construction");
  expect(suggestWarrantySlug("A")).toBe("");
  expect(isWarrantySlug(suggestWarrantySlug("x".repeat(49) + " y"))).toBe(true);
  expect(warrantyPageUrl("https://site.example", "gc")).toBe("https://site.example/warranty/gc");
});
