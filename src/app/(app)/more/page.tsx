import { ChevronRightIcon, SettingsIcon, UsersIcon } from "lucide-react";

import { SignOutButton } from "@/components/app-shell/sign-out-button";
import { PageHeader } from "@/components/app-shell/page-header";
import { ButtonLink } from "@/components/button-link";
import { isAdminRole, ROLE_LABELS } from "@/lib/auth/roles";
import { requireMembership } from "@/lib/auth/session";

export const metadata = { title: "More · ContractorCRM" };

export default async function MorePage() {
  const { membership, fullName, email } = await requireMembership();

  return (
    <>
      <PageHeader title="More" />
      <div className="grid gap-6 p-4 md:max-w-md md:p-8">
        <dl className="grid gap-4 rounded-xl border p-4">
          <div>
            <dt className="text-xs text-muted-foreground">Company</dt>
            <dd className="font-medium">{membership.companyName}</dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">You</dt>
            <dd className="font-medium">{membership.fullName ?? fullName ?? "—"}</dd>
            <dd className="text-sm text-muted-foreground">{email}</dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">Role</dt>
            <dd className="font-medium">{ROLE_LABELS[membership.role]}</dd>
          </div>
        </dl>
        <ButtonLink href="/team" variant="outline" size="touch" className="justify-between">
          <span className="inline-flex items-center gap-2">
            <UsersIcon aria-hidden />
            Team
          </span>
          <ChevronRightIcon aria-hidden />
        </ButtonLink>
        {isAdminRole(membership.role) ? (
          <ButtonLink href="/settings" variant="outline" size="touch" className="justify-between">
            <span className="inline-flex items-center gap-2">
              <SettingsIcon aria-hidden />
              Settings
            </span>
            <ChevronRightIcon aria-hidden />
          </ButtonLink>
        ) : null}
        <SignOutButton size="touch" />
      </div>
    </>
  );
}
