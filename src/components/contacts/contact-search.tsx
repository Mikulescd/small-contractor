"use client";

import { SearchIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";

import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

/** Search box that updates ?q= as you type (debounced), keeping the old results until new ones arrive. */
export function ContactSearch({ initialQuery, basePath = "/contacts" }: { initialQuery: string; basePath?: string }) {
  const router = useRouter();
  const [value, setValue] = useState(initialQuery);
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    const q = value.trim();
    if (q === initialQuery.trim()) return;
    const timer = setTimeout(() => {
      startTransition(() => {
        router.replace(q ? `${basePath}?q=${encodeURIComponent(q)}` : basePath, { scroll: false });
      });
    }, 300);
    return () => clearTimeout(timer);
  }, [value, initialQuery, router, basePath]);

  return (
    <form role="search" onSubmit={(e) => e.preventDefault()} className="relative">
      <SearchIcon className="pointer-events-none absolute top-1/2 left-3 size-5 -translate-y-1/2 text-muted-foreground" aria-hidden />
      <Input
        type="search"
        aria-label="Search contacts"
        placeholder="Search name, phone or email"
        value={value}
        onChange={(e) => setValue(e.target.value)}
        className={cn("h-12 pl-10", pending && "opacity-70")}
        autoComplete="off"
      />
    </form>
  );
}
