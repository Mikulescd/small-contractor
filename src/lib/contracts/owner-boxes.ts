import type { ContractField } from "./fields";

export type BoxKind = "signature" | "initials";
export type OwnerBox = { field: ContractField; kind: BoxKind };

/** The signer's signature and initials boxes, top to bottom through the pages (left to right on a line). */
export function ownerBoxes(fields: readonly ContractField[], signer: string): OwnerBox[] {
  return fields
    .filter((f) => f.key === `${signer}_signature` || f.key === `${signer}_initials`)
    .map((field) => ({ field, kind: (field.key.endsWith("_initials") ? "initials" : "signature") as BoxKind }))
    .sort((a, b) => a.field.page - b.field.page || a.field.y - b.field.y || a.field.x - b.field.x);
}

/** The first empty box from the top, or null when every box is signed. */
export function nextEmptyBox(boxes: readonly OwnerBox[], filled: Readonly<Record<string, unknown>>): OwnerBox | null {
  return boxes.find((b) => !filled[b.field.id]) ?? null;
}

/** Words for a box, for screen readers and the signing panel's heading. */
export function boxLabel(box: OwnerBox, n: number, total: number): string {
  return `${box.kind === "initials" ? "Initials" : "Signature"} ${n} of ${total}, page ${box.field.page + 1}`;
}
