import { Suspense } from "react";

import { requireUser } from "@/lib/auth/session";

import { ResetPasswordForm } from "./reset-password-form";

export const metadata = { title: "Choose a new password · ContractorCRM" };

/** Reached from the reset email: /auth/callback signs them in, then sends them here. */
export default function ResetPasswordPage() {
  return (
    <main className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center gap-8 px-5 py-10">
      <p className="text-center text-2xl font-semibold tracking-tight">ContractorCRM</p>
      <Suspense>
        <ResetPassword />
      </Suspense>
    </main>
  );
}

async function ResetPassword() {
  const user = await requireUser();
  return (
    <div className="grid gap-6">
      <div className="grid gap-1">
        <h1 className="text-xl font-semibold">Choose a new password</h1>
        <p className="text-sm break-words text-muted-foreground">For {user.email}</p>
      </div>
      <ResetPasswordForm />
    </div>
  );
}
