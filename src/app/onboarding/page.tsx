import { redirect } from "next/navigation";
import { Suspense } from "react";

import { AcceptInviteButton } from "@/components/team/accept-invite-button";
import { ROLE_LABELS } from "@/lib/auth/roles";
import { getCurrentMembership, requireUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";

import { OnboardingForm } from "./onboarding-form";

export const metadata = { title: "Set up your company · ContractorCRM" };

export default function OnboardingPage() {
  return (
    <main className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center gap-8 px-5 py-10">
      <p className="text-center text-2xl font-semibold tracking-tight">ContractorCRM</p>
      <Suspense>
        <Onboarding />
      </Suspense>
    </main>
  );
}

async function Onboarding() {
  const user = await requireUser();
  if (await getCurrentMembership()) redirect("/jobs");

  // Invites waiting for this email (e.g. they signed up from an invite link and confirmed by email).
  const supabase = await createClient();
  const { data: invites } = await supabase.rpc("my_invitations");
  const form = <OnboardingForm defaultFullName={user.fullName ?? ""} />;

  if (!invites?.length) {
    return (
      <div className="grid gap-6">
        <div className="grid gap-1">
          <h1 className="text-xl font-semibold">Set up your company</h1>
          <p className="text-sm text-muted-foreground">You can invite your team after this.</p>
        </div>
        {form}
      </div>
    );
  }

  return (
    <div className="grid gap-8">
      <section className="grid gap-4" aria-labelledby="invites-heading">
        <h1 id="invites-heading" className="text-xl font-semibold">
          You&apos;ve been invited
        </h1>
        <ul className="grid gap-3">
          {invites.map((invite) => (
            <li key={invite.id} className="grid gap-3 rounded-xl border p-4">
              <p>
                <span className="font-medium">{invite.company_name}</span>
                <span className="text-muted-foreground"> · {ROLE_LABELS[invite.role]}</span>
              </p>
              <AcceptInviteButton invitationId={invite.id} companyName={invite.company_name} />
            </li>
          ))}
        </ul>
      </section>
      <section className="grid gap-4" aria-labelledby="own-company-heading">
        <div className="grid gap-1">
          <h2 id="own-company-heading" className="text-lg font-semibold">
            Or start your own company
          </h2>
          <p className="text-sm text-muted-foreground">Only if you&apos;re not joining the team above.</p>
        </div>
        {form}
      </section>
    </div>
  );
}
