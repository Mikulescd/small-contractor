import { FinishEmailLink } from "./finish-email-link";

export const metadata = { title: "Opening your link · ContractorCRM" };

/** Links in Supabase's emails land here (see lib/supabase/email-links.ts). */
export default function AuthCallbackPage() {
  return (
    <main className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center gap-8 px-5 py-10 text-center">
      <p className="text-2xl font-semibold tracking-tight">ContractorCRM</p>
      <FinishEmailLink />
    </main>
  );
}
