import Link from "next/link";
import { Suspense } from "react";

import { LoginForm } from "./login-form";

export const metadata = { title: "Log in · ContractorCRM" };

export default function LoginPage() {
  return (
    <div className="grid gap-6">
      <h1 className="text-xl font-semibold">Log in</h1>
      {/* LoginForm reads ?next= from the URL, which needs a Suspense boundary. */}
      <Suspense>
        <LoginForm />
      </Suspense>
      <p className="text-center text-sm text-muted-foreground">
        New to ContractorCRM?{" "}
        <Link href="/signup" className="font-medium text-foreground underline underline-offset-4">
          Create an account
        </Link>
      </p>
    </div>
  );
}
