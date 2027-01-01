"use client";

import { saveTemplateFields } from "@/app/(app)/settings/agreement-actions";
import {
  defaultSize,
  FIELD_CHOICES,
  fieldLabel,
  type TemplateField,
} from "@/lib/agreements/fields";
import type { PageSize } from "@/lib/agreements/stamp";

import { BoxEditor, type BoxChoice } from "./box-editor";

type Props = {
  templateId: string;
  pdfUrl: string;
  pages: PageSize[];
  fields: TemplateField[];
  /** Agreements were sent with it: show the boxes, but they can't change. */
  locked: boolean;
};

const hasFormat = (f: Partial<Pick<TemplateField, "type">>) => f.type === "effective_date" || f.type === "date";

export function boxColor(f: Pick<TemplateField, "signer">) {
  if (f.signer === "rep") return "border-blue-600 bg-blue-500/15 text-blue-900";
  if (f.signer === "owner") return "border-emerald-600 bg-emerald-500/15 text-emerald-900";
  return "border-amber-600 bg-amber-400/20 text-amber-900";
}

const CHOICES: BoxChoice<TemplateField>[] = FIELD_CHOICES.map((c) => ({
  key: c.key,
  label: c.label,
  make: () => ({ type: c.type, ...(c.signer ? { signer: c.signer } : {}) }),
  size: defaultSize(c.type),
}));

/** Boxes on the Independent Contractor Agreement. */
export function FieldEditor({ templateId, pdfUrl, pages, fields, locked }: Props) {
  return (
    <BoxEditor<TemplateField>
      pdfUrl={pdfUrl}
      pages={pages}
      boxes={fields}
      locked={locked}
      lockedNote="Agreements were sent with this template, so its boxes can't change. To change them, upload the PDF again in Sales settings."
      choices={CHOICES}
      labelOf={fieldLabel}
      colorOf={boxColor}
      hasFormat={hasFormat}
      checklist={(boxes) =>
        (["rep", "owner"] as const).map((s) => ({
          label: s === "rep" ? "A box for the sales rep's signature" : "A box for the owner's signature",
          done: boxes.some((f) => f.type === "signature" && f.signer === s),
        }))
      }
      notReadyNote="Agreements can be sent once there's a box for each signature."
      save={(boxes) => saveTemplateFields(templateId, boxes)}
      previewPath={`/settings/agreements/${templateId}/preview`}
      previewNote="A sample with today's date and the names Sample Contractor and Sample Owner, written where the signatures go."
    />
  );
}
