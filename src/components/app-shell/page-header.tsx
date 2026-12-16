export function PageHeader({ title, children }: { title: string; children?: React.ReactNode }) {
  return (
    <header className="flex items-center justify-between gap-3 border-b px-4 py-4 md:px-8 md:py-6">
      <h1 className="text-xl font-semibold md:text-2xl">{title}</h1>
      {children}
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
