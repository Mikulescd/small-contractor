"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useId, useState, useTransition } from "react";
import { useForm } from "react-hook-form";

import { removeDocusign, saveDocusign } from "@/app/(app)/settings/actions";
import { FormField, FormMessage } from "@/components/form-field";
import { SelectField } from "@/components/select-field";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { docusignSchema, type DocusignConfig, type DocusignInput } from "@/lib/validation/settings";

const BLANK: DocusignInput = { environment: "demo", accountId: "", integrationKey: "", userId: "", privateKey: "" };

/** The private key is write-only: once saved it can be replaced or removed, never shown. */
export function DocusignForm({ saved }: { saved: DocusignConfig | null }) {
  const keyId = useId();
  const [result, setResult] = useState<{ tone: "error" | "success"; text: string } | null>(null);
  const [removing, startRemoving] = useTransition();
  const form = useForm<DocusignInput>({
    resolver: zodResolver(docusignSchema),
    defaultValues: { ...BLANK, ...saved },
  });
  const { errors, isSubmitting } = form.formState;

  const onSubmit = form.handleSubmit(async (values) => {
    setResult(null);
    if (!saved && !values.privateKey) {
      form.setError("privateKey", { message: "Paste the private key" });
      return;
    }
    const res = await saveDocusign(values);
    if (res?.error) {
      setResult({ tone: "error", text: res.error });
      return;
    }
    form.reset({ ...values, privateKey: "" });
    setResult({ tone: "success", text: "DocuSign credentials saved." });
  });

  function remove() {
    if (!window.confirm("Remove the DocuSign credentials? The saved private key is erased.")) return;
    setResult(null);
    startRemoving(async () => {
      const res = await removeDocusign();
      if (res?.error) {
        setResult({ tone: "error", text: res.error });
        return;
      }
      form.reset(BLANK);
      setResult({ tone: "success", text: "DocuSign credentials removed." });
    });
  }

  return (
    <form onSubmit={onSubmit} noValidate aria-label="DocuSign" className="grid gap-4">
      <div className="flex items-center justify-between gap-2">
        <h3 className="font-semibold">DocuSign</h3>
        <span className="text-sm text-muted-foreground">{saved ? "Saved" : "Not set up"}</span>
      </div>
      <SelectField id="environment" label="Account type" {...form.register("environment")}>
        <option value="demo">Developer (testing)</option>
        <option value="production">Production (real documents)</option>
      </SelectField>
      <FormField
        id="accountId"
        label="API account ID"
        autoComplete="off"
        error={errors.accountId?.message}
        {...form.register("accountId")}
      />
      <FormField
        id="integrationKey"
        label="Integration key"
        autoComplete="off"
        error={errors.integrationKey?.message}
        {...form.register("integrationKey")}
      />
      <FormField
        id="userId"
        label="User ID"
        autoComplete="off"
        error={errors.userId?.message}
        {...form.register("userId")}
      />
      <div className="grid gap-2">
        <Label htmlFor={keyId}>{saved ? "Replace private key (optional)" : "RSA private key"}</Label>
        <Textarea
          id={keyId}
          rows={4}
          autoComplete="off"
          spellCheck={false}
          placeholder={saved ? "A key is saved. Leave blank to keep it." : "-----BEGIN RSA PRIVATE KEY-----"}
          aria-invalid={errors.privateKey ? true : undefined}
          aria-describedby={errors.privateKey ? `${keyId}-error` : undefined}
          className="max-h-48 font-mono"
          {...form.register("privateKey")}
        />
        {errors.privateKey ? (
          <p id={`${keyId}-error`} className="text-sm text-destructive">
            {errors.privateKey.message}
          </p>
        ) : null}
      </div>
      {result ? <FormMessage tone={result.tone}>{result.text}</FormMessage> : null}
      <Button type="submit" size="touch" disabled={isSubmitting || removing}>
        {isSubmitting ? "Saving…" : "Save DocuSign"}
      </Button>
      {saved ? (
        <Button type="button" variant="outline" size="touch" onClick={remove} disabled={isSubmitting || removing}>
          {removing ? "Removing…" : "Remove DocuSign"}
        </Button>
      ) : null}
    </form>
  );
}
