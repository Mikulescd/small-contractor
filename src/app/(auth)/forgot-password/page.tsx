import Link from "next/link";
import { Suspense } from "react";

import { ForgotPasswordForm } from "./forgot-password-form";

export const metadata = { title: "Reset password · ContractorCRM" };

export default function ForgotPasswordPage() {
  return (
    <div className="grid gap-6">
      <div className="grid gap-1">
        <h1 className="text-xl font-semibold">Reset your password</h1>
        <p className="text-sm text-muted-foreground">We&apos;ll email you a link to choose a new one.</p>
      </div>
      {/* The form reads ?error= from the URL, which needs a Suspense boundary. */}
      <Suspense>
        <ForgotPasswordForm />
      </Suspense>
      <p className="text-center text-sm text-muted-foreground">
        <Link href="/login" className="font-medium text-foreground underline underline-offset-4">
          Back to log in
        </Link>
      </p>
    </div>
  );
}
