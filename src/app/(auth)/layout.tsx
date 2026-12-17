export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <main className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center gap-8 px-5 py-10">
      <p className="text-center text-2xl font-semibold tracking-tight">ContractorCRM</p>
      {children}
    </main>
  );
}
