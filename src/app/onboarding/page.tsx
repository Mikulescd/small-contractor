import { redirect } from "next/navigation";
import { Suspense } from "react";

import { getCurrentMembership, requireUser } from "@/lib/auth/session";

import { OnboardingForm } from "./onboarding-form";

export const metadata = { title: "Set up your company · ContractorCRM" };

export default function OnboardingPage() {
  return (
    <main className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center gap-8 px-5 py-10">
      <p className="text-center text-2xl font-semibold tracking-tight">ContractorCRM</p>
      <div className="grid gap-6">
        <div className="grid gap-1">
          <h1 className="text-xl font-semibold">Set up your company</h1>
          <p className="text-sm text-muted-foreground">You can invite your team after this.</p>
        </div>
        <Suspense>
          <Onboarding />
        </Suspense>
      </div>
    </main>
  );
}

async function Onboarding() {
  const user = await requireUser();
  if (await getCurrentMembership()) redirect("/jobs");
  return <OnboardingForm defaultFullName={user.fullName ?? ""} />;
}
