import { describe, expect, it } from "vitest";

import type { ContractField } from "./fields";
import { boxLabel, nextEmptyBox, ownerBoxes } from "./owner-boxes";

const box = (id: string, key: string, page: number, y: number, x = 0.1): ContractField =>
  ({ id, key, page, x, y, w: 0.2, h: 0.05 }) as ContractField;

const fields = [
  box("c", "owner1_signature", 1, 0.8),
  box("a", "owner1_initials", 0, 0.9),
  box("x", "owner2_signature", 0, 0.1),
  box("b", "owner1_signature", 1, 0.2),
  box("d", "owner1_initials", 1, 0.2, 0.6),
  box("r", "rep_signature", 1, 0.5),
  box("t", "owner1_date", 1, 0.3),
];

describe("ownerBoxes", () => {
  it("lists only the signer's signature and initials boxes, top to bottom through the pages", () => {
    expect(ownerBoxes(fields, "owner1").map((b) => `${b.field.id}:${b.kind}`)).toEqual([
      "a:initials",
      "b:signature",
      "d:initials",
      "c:signature",
    ]);
    expect(ownerBoxes(fields, "owner2").map((b) => b.field.id)).toEqual(["x"]);
  });
});

describe("nextEmptyBox", () => {
  const boxes = ownerBoxes(fields, "owner1");
  it("is the first empty box from the top, even after one further down was signed", () => {
    expect(nextEmptyBox(boxes, {})?.field.id).toBe("a");
    expect(nextEmptyBox(boxes, { a: "png", c: "png" })?.field.id).toBe("b");
  });
  it("is null when every box is signed", () => {
    expect(nextEmptyBox(boxes, { a: 1, b: 1, c: 1, d: 1 })).toBeNull();
  });
});

it("boxLabel says the kind, the count and the page", () => {
  const [first] = ownerBoxes(fields, "owner1");
  expect(boxLabel(first!, 1, 4)).toBe("Initials 1 of 4, page 1");
});
