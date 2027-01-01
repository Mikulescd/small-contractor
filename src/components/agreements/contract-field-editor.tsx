"use client";

import { saveContractFields } from "@/app/(app)/settings/contract-actions";
import { SelectField } from "@/components/select-field";
import type { PageSize } from "@/lib/agreements/stamp";
import {
  contractChoices,
  contractDefaultSize,
  contractFieldLabel,
  contractFieldsReady,
  fieldKind,
  fieldSigner,
  MARK_STYLE_LABELS,
  MARK_STYLES,
  type ContractField,
  type ContractKey,
  type MarkStyle,
} from "@/lib/contracts/fields";
import { alreadyPlaced, suggestContractFields } from "@/lib/contracts/suggest";
import type { ScopeItem } from "@/lib/scope/items";

import { BoxEditor, type BoxChoice } from "./box-editor";
import { readPdfText } from "./pdf-pages";

type Props = {
  templateId: string;
  pdfUrl: string;
  pages: PageSize[];
  fields: ContractField[];
  items: ScopeItem[];
  /** Documents were made from it: show the boxes, but they can't change. */
  locked: boolean;
};

const COLORS = {
  owner1: "border-emerald-600 bg-emerald-500/15 text-emerald-900",
  owner2: "border-teal-600 bg-teal-400/20 text-teal-900",
  rep: "border-blue-600 bg-blue-500/15 text-blue-900",
  company: "border-violet-600 bg-violet-500/15 text-violet-900",
};

function colorOf(f: ContractField) {
  const signer = fieldSigner(f);
  if (signer) return COLORS[signer];
  if (fieldKind(f) === "mark") return "border-rose-600 bg-rose-500/15 text-rose-900";
  return "border-amber-600 bg-amber-400/20 text-amber-900";
}

/** Owner 1 box ↔ the same box for Owner 2. */
function otherOwner(key: ContractKey): ContractKey | null {
  if (key.startsWith("owner1_")) return key.replace("owner1_", "owner2_") as ContractKey;
  if (key.startsWith("owner2_")) return key.replace("owner2_", "owner1_") as ContractKey;
  return null;
}

/** Boxes on a customer contract. */
export function ContractFieldEditor({ templateId, pdfUrl, pages, fields, items, locked }: Props) {
  const choices: BoxChoice<ContractField>[] = contractChoices(items).map((c) => ({
    key: c.key,
    label: c.label,
    group: c.group,
    make: () => c.field,
    size: contractDefaultSize(c.field),
  }));

  async function suggest(boxes: ContractField[]) {
    const text = await readPdfText(pdfUrl);
    const drafts = suggestContractFields(text, items);
    const placed: ContractField[] = [...boxes];
    const added: ContractField[] = [];
    for (const d of drafts) {
      if (alreadyPlaced(placed, d)) continue;
      const box = { ...d, id: crypto.randomUUID().slice(0, 8) };
      placed.push(box);
      added.push(box);
    }
    return added;
  }

  return (
    <BoxEditor<ContractField>
      pdfUrl={pdfUrl}
      pages={pages}
      boxes={fields}
      locked={locked}
      lockedNote="Documents were made from this contract, so its boxes can't change. To change them, upload the PDF again in Sales settings."
      choices={choices}
      labelOf={(f) => contractFieldLabel(f, items)}
      colorOf={colorOf}
      hasFormat={(f) => f.key !== undefined && fieldKind({ key: f.key }) === "date"}
      checklist={(boxes) => [{ label: "A box for Owner 1's signature", done: contractFieldsReady(boxes) }]}
      notReadyNote="The contract can be used once there's a box for Owner 1's signature."
      save={(boxes) => saveContractFields(templateId, boxes)}
      previewPath={`/settings/contracts/${templateId}/preview`}
      previewNote="A sample with today's date, made-up owners and job details, every scope item picked, and the names written where signatures go."
      suggest={suggest}
      panelExtra={(box, change) => {
        const other = otherOwner(box.key);
        return (
          <>
            {fieldKind(box) === "mark" ? (
              <SelectField
                id="selectedMark"
                label="Mark with"
                value={box.mark ?? "x"}
                onChange={(e) => change({ ...box, mark: e.target.value as MarkStyle })}
              >
                {MARK_STYLES.map((m) => (
                  <option key={m} value={m}>
                    {MARK_STYLE_LABELS[m]}
                  </option>
                ))}
              </SelectField>
            ) : null}
            {other ? (
              <SelectField
                id="selectedOwner"
                label="Whose"
                value={box.key.slice(0, 6)}
                onChange={(e) => {
                  if (e.target.value !== box.key.slice(0, 6)) change({ ...box, key: other });
                }}
              >
                <option value="owner1">Owner 1</option>
                <option value="owner2">Owner 2</option>
              </SelectField>
            ) : null}
          </>
        );
      }}
    />
  );
}
