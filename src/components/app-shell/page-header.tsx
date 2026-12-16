import { ChevronLeftIcon } from "lucide-react";
import Link from "next/link";

type PageHeaderProps = {
  title: string;
  back?: { href: string; label: string };
  children?: React.ReactNode;
};

export function PageHeader({ title, back, children }: PageHeaderProps) {
  return (
    <header className="border-b px-4 py-3 md:px-8 md:py-6">
      {back ? (
        <Link
          href={back.href}
          className="-ml-2 mb-1 inline-flex h-10 items-center gap-1 rounded-lg px-2 text-sm text-muted-foreground hover:text-foreground"
        >
          <ChevronLeftIcon className="size-4" aria-hidden />
          {back.label}
        </Link>
      ) : null}
      <div className="flex min-h-10 items-center justify-between gap-3">
        <h1 className="min-w-0 truncate text-xl font-semibold md:text-2xl">{title}</h1>
        {children}
      </div>
    </header>
  );
}

export function ComingSoon({ children }: { children: React.ReactNode }) {
  return (
    <div className="m-4 rounded-xl border border-dashed p-8 text-center text-muted-foreground md:m-8">
      {children}
    </div>
  );
}
