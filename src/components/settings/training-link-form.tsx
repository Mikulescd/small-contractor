"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useState } from "react";
import { useForm } from "react-hook-form";

import { saveTrainingLink } from "@/app/(app)/settings/actions";
import { FormField, FormMessage } from "@/components/form-field";
import { Button } from "@/components/ui/button";
import { trainingLinkSchema, type TrainingLinkInput } from "@/lib/validation/settings";

export function TrainingLinkForm({ url }: { url: string }) {
  const [result, setResult] = useState<{ tone: "error" | "success"; text: string } | null>(null);
  const form = useForm<TrainingLinkInput>({ resolver: zodResolver(trainingLinkSchema), defaultValues: { url } });
  const { errors, isSubmitting } = form.formState;

  const onSubmit = form.handleSubmit(async (values) => {
    setResult(null);
    const res = await saveTrainingLink(values);
    if (res?.error) {
      setResult({ tone: "error", text: res.error });
      return;
    }
    setResult({ tone: "success", text: values.url.trim() ? "Training link saved." : "Training link removed." });
  });

  return (
    <form onSubmit={onSubmit} noValidate aria-label="Education link" className="grid gap-4">
      <FormField
        id="trainingUrl"
        label="Training website address"
        type="text"
        inputMode="url"
        autoCapitalize="none"
        autoCorrect="off"
        placeholder="https://training.example.com"
        error={errors.url?.message}
        {...form.register("url")}
      />
      {result ? <FormMessage tone={result.tone}>{result.text}</FormMessage> : null}
      <Button type="submit" size="touch" disabled={isSubmitting}>
        {isSubmitting ? "Saving…" : "Save training link"}
      </Button>
    </form>
  );
}
