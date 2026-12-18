import { ChevronDownIcon } from "lucide-react";

/** One collapsible menu on the Settings page. Plain <details>, so it works without JavaScript. */
export function SettingsMenu({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children: React.ReactNode;
}) {
  return (
    <details className="group rounded-xl border">
      <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-3 rounded-xl px-4 py-3 outline-none focus-visible:ring-3 focus-visible:ring-ring/50 [&::-webkit-details-marker]:hidden">
        <span className="grid gap-0.5">
          <span role="heading" aria-level={2} className="font-semibold">
            {title}
          </span>
          <span className="text-sm text-muted-foreground">{description}</span>
        </span>
        <ChevronDownIcon className="size-5 shrink-0 transition-transform group-open:rotate-180" aria-hidden />
      </summary>
      <div className="grid gap-4 border-t p-4">{children}</div>
    </details>
  );
}
