import { FileSignatureIcon } from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";

import { BottomNav } from "@/components/app-shell/bottom-nav";
import { SidebarNav } from "@/components/app-shell/sidebar-nav";
import { SignOutButton } from "@/components/app-shell/sign-out-button";
import { myAgreement } from "@/lib/agreements/queries";
import { requireMembership } from "@/lib/auth/session";

/**
 * Signed-in app frame. The nav renders instantly (static); everything that
 * reads the session streams in behind Suspense boundaries.
 */
export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-dvh">
      <aside className="sticky top-0 hidden h-dvh w-60 shrink-0 flex-col border-r bg-sidebar md:flex">
        <p className="px-5 py-5 text-lg font-semibold tracking-tight">ContractorCRM</p>
        <SidebarNav />
        <div className="mt-auto border-t p-3">
          <Suspense fallback={<div className="h-20" />}>
            <AccountSummary />
          </Suspense>
        </div>
      </aside>

      <main className="flex min-w-0 flex-1 flex-col pb-[calc(4rem+env(safe-area-inset-bottom))] md:pb-0">
        <Suspense fallback={null}>
          <AgreementReminder />
        </Suspense>
        <Suspense fallback={<PageSkeleton />}>
          <MembershipGate>{children}</MembershipGate>
        </Suspense>
      </main>

      <BottomNav />
    </div>
  );
}

/** Sends users without a company to onboarding before rendering any app page. */
async function MembershipGate({ children }: { children: React.ReactNode }) {
  await requireMembership();
  return children;
}

/** Sales reps with an agreement to sign see this on every page until they sign. */
async function AgreementReminder() {
  const { id, membership } = await requireMembership();
  const agreement = await myAgreement(membership, id);
  if (agreement?.state !== "sign") return null;
  return (
    <Link
      href={`/agreements/${agreement.id}`}
      className="flex min-h-12 items-center gap-2 bg-primary px-4 py-2 text-sm font-medium text-primary-foreground"
    >
      <FileSignatureIcon className="size-4 shrink-0" aria-hidden />
      Please sign your {agreement.title}.
    </Link>
  );
}

async function AccountSummary() {
  const { membership, fullName, email } = await requireMembership();
  return (
    <div className="grid gap-3">
      <div className="min-w-0 px-2">
        <p className="truncate text-sm font-medium" data-testid="company-name">
          {membership.companyName}
        </p>
        <p className="truncate text-xs text-muted-foreground">{membership.fullName ?? fullName ?? email}</p>
      </div>
      <SignOutButton />
    </div>
  );
}

function PageSkeleton() {
  return (
    <div className="grid gap-4 p-4 md:p-8" aria-busy="true" aria-label="Loading">
      <div className="h-7 w-40 animate-pulse rounded-md bg-muted" />
      <div className="h-24 animate-pulse rounded-xl bg-muted" />
    </div>
  );
}
