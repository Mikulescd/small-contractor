import Link from "next/link";
import { Suspense } from "react";

import { SignupForm } from "./signup-form";

export const metadata = { title: "Create account · ContractorCRM" };

export default function SignupPage() {
  return (
    <div className="grid gap-6">
      <div className="grid gap-1">
        <h1 className="text-xl font-semibold">Create your account</h1>
        <p className="text-sm text-muted-foreground">Next, you&apos;ll set up your company or join your team.</p>
      </div>
      {/* SignupForm reads ?email= from the URL, which needs a Suspense boundary. */}
      <Suspense>
        <SignupForm />
      </Suspense>
      <p className="text-center text-sm text-muted-foreground">
        Already have an account?{" "}
        <Link href="/login" className="font-medium text-foreground underline underline-offset-4">
          Log in
        </Link>
      </p>
    </div>
  );
}
