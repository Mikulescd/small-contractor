"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { ArrowDownIcon, ArrowUpIcon, PlusIcon } from "lucide-react";
import { useState, useTransition } from "react";
import { useForm } from "react-hook-form";

import {
  addStandardScope,
  moveScopeItem,
  removeScopeItem,
  saveScopeItem,
  setScopeItemRetired,
} from "@/app/(app)/settings/scope-actions";
import { FormField, FormMessage } from "@/components/form-field";
import { SelectField } from "@/components/select-field";
import { Button } from "@/components/ui/button";
import { SCOPE_SECTION_LABELS, SCOPE_SECTIONS, type ScopeItem, type ScopeSection } from "@/lib/scope/items";
import { scopeItemSchema, type ScopeItemInput } from "@/lib/validation/scope";

type Run = (action: () => Promise<{ error: string } | { retired: true } | undefined>) => void;

/** Sales settings: the company's scope list, in two sections. */
export function ScopeList({ items }: { items: ScopeItem[] }) {
  const [adding, setAdding] = useState<ScopeSection | null>(null);
  const [pending, startTransition] = useTransition();
  const [message, setMessage] = useState<{ tone: "error" | "success"; text: string } | null>(null);
  const retired = items.filter((i) => i.retired);

  const run: Run = (action) => {
    setMessage(null);
    startTransition(async () => {
      const result = await action();
      if (result && "error" in result) setMessage({ tone: "error", text: result.error });
      else if (result && "retired" in result)
        setMessage({ tone: "success", text: "That item is on a job, so it was retired instead of deleted." });
    });
  };

  return (
    <div className="grid grid-cols-1 gap-4">
      {items.length === 0 ? (
        <div className="grid gap-2 rounded-lg border p-4">
          <p className="text-sm text-muted-foreground">
            No scope items yet. Start from a standard roofing list and change it, or add your own.
          </p>
          <Button type="button" size="touch" disabled={pending} onClick={() => run(addStandardScope)}>
            Add the standard roofing list
          </Button>
        </div>
      ) : null}
      {SCOPE_SECTIONS.map((section) => {
        const list = items.filter((i) => i.section === section && !i.retired);
        const label = SCOPE_SECTION_LABELS[section];
        return (
          <div key={section} className="grid grid-cols-1 gap-2">
            <h4 className="text-sm font-semibold">{label}</h4>
            {list.length ? (
              <ul className="grid grid-cols-1 gap-2" aria-label={label}>
                {list.map((item, n) => (
                  <ScopeRow key={item.id} item={item} first={n === 0} last={n === list.length - 1} run={run} pending={pending} />
                ))}
              </ul>
            ) : (
              <p className="text-sm text-muted-foreground">None yet.</p>
            )}
            {adding === section ? (
              <div className="rounded-lg border p-4">
                <ScopeForm section={section} onDone={() => setAdding(null)} />
              </div>
            ) : (
              <Button type="button" variant="outline" size="touch" onClick={() => setAdding(section)}>
                <PlusIcon aria-hidden />
                Add to {label}
              </Button>
            )}
          </div>
        );
      })}
      {message ? <FormMessage tone={message.tone}>{message.text}</FormMessage> : null}
      {retired.length ? (
        <div className="grid gap-2">
          <h4 className="text-sm font-medium text-muted-foreground">Retired items</h4>
          <p className="text-sm text-muted-foreground">They stay on jobs that have them but can&apos;t be picked again.</p>
          <ul className="grid grid-cols-1 gap-2" aria-label="Retired scope items">
            {retired.map((item) => (
              <li key={item.id} className="flex items-center justify-between gap-3 rounded-lg border p-3">
                <span className="min-w-0 break-words">{item.name}</span>
                <Button
                  type="button"
                  variant="outline"
                  size="touch"
                  aria-label={`Bring back ${item.name}`}
                  disabled={pending}
                  onClick={() => run(() => setScopeItemRetired(item.id, false))}
                >
                  Bring back
                </Button>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}

/** "Shingle, Tile, Metal · Brand" */
function itemSummary(item: ScopeItem) {
  return [item.choices.join(", "), item.numberLabel, item.textLabel].filter(Boolean).join(" · ");
}

function ScopeRow({ item, first, last, run, pending }: { item: ScopeItem; first: boolean; last: boolean; run: Run; pending: boolean }) {
  const [editing, setEditing] = useState(false);
  if (editing) {
    return (
      <li className="rounded-lg border p-4">
        <ScopeForm item={item} section={item.section} onDone={() => setEditing(false)} />
      </li>
    );
  }
  const summary = itemSummary(item);
  return (
    <li className="grid grid-cols-1 gap-3 rounded-lg border p-3">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="font-medium break-words">{item.name}</p>
          {summary ? <p className="text-sm break-words text-muted-foreground">{summary}</p> : null}
        </div>
        <div className="flex shrink-0 gap-1">
          <Button
            type="button"
            variant="outline"
            size="touch"
            className="w-12 px-0"
            aria-label={`Move ${item.name} up`}
            disabled={pending || first}
            onClick={() => run(() => moveScopeItem(item.id, "up"))}
          >
            <ArrowUpIcon aria-hidden />
          </Button>
          <Button
            type="button"
            variant="outline"
            size="touch"
            className="w-12 px-0"
            aria-label={`Move ${item.name} down`}
            disabled={pending || last}
            onClick={() => run(() => moveScopeItem(item.id, "down"))}
          >
            <ArrowDownIcon aria-hidden />
          </Button>
        </div>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <Button type="button" variant="outline" size="touch" aria-label={`Edit ${item.name}`} disabled={pending} onClick={() => setEditing(true)}>
          Edit
        </Button>
        <Button
          type="button"
          variant="outline"
          size="touch"
          aria-label={`Remove ${item.name}`}
          disabled={pending}
          onClick={() => {
            if (window.confirm(`Remove ${item.name} from the scope list?`)) run(() => removeScopeItem(item.id));
          }}
        >
          Remove
        </Button>
      </div>
    </li>
  );
}

function ScopeForm({ item, section, onDone }: { item?: ScopeItem; section: ScopeSection; onDone: () => void }) {
  const [formError, setFormError] = useState<string | null>(null);
  const form = useForm<ScopeItemInput>({
    resolver: zodResolver(scopeItemSchema),
    defaultValues: {
      section,
      name: item?.name ?? "",
      choices: item?.choices.join(", ") ?? "",
      numberLabel: item?.numberLabel ?? "",
      textLabel: item?.textLabel ?? "",
    },
  });
  const { errors, isSubmitting } = form.formState;

  const onSubmit = form.handleSubmit(async (values) => {
    setFormError(null);
    const result = await saveScopeItem(values, item?.id);
    if (result?.error) setFormError(result.error);
    else onDone();
  });

  return (
    <form onSubmit={onSubmit} noValidate aria-label={item ? `Edit ${item.name}` : "New scope item"} className="grid gap-4">
      <FormField id="scopeName" label="Name" autoComplete="off" placeholder="Gutters" error={errors.name?.message} {...form.register("name")} />
      {item ? (
        <SelectField id="scopeSection" label="Section" {...form.register("section")}>
          {SCOPE_SECTIONS.map((s) => (
            <option key={s} value={s}>
              {SCOPE_SECTION_LABELS[s]}
            </option>
          ))}
        </SelectField>
      ) : null}
      <FormField
        id="scopeChoices"
        label="Choices to pick from, separated by commas (optional)"
        autoComplete="off"
        placeholder="Full, Partial"
        error={errors.choices?.message}
        {...form.register("choices")}
      />
      <FormField
        id="scopeNumber"
        label="Ask for a number, labeled (optional)"
        autoComplete="off"
        placeholder="How many"
        error={errors.numberLabel?.message}
        {...form.register("numberLabel")}
      />
      <FormField
        id="scopeText"
        label="Ask for a short text, labeled (optional)"
        autoComplete="off"
        placeholder="Color"
        error={errors.textLabel?.message}
        {...form.register("textLabel")}
      />
      {formError ? <FormMessage tone="error">{formError}</FormMessage> : null}
      <div className="flex gap-2">
        <Button type="submit" size="touch" disabled={isSubmitting} className="flex-1">
          {isSubmitting ? "Saving…" : item ? "Save item" : "Add item"}
        </Button>
        <Button type="button" variant="outline" size="touch" onClick={onDone}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
