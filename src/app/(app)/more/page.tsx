import Link from "next/link";
import { ChevronRightIcon, ExternalLinkIcon, GraduationCapIcon, HardHatIcon, SettingsIcon, UsersIcon } from "lucide-react";

import { SignOutButton } from "@/components/app-shell/sign-out-button";
import { PageHeader } from "@/components/app-shell/page-header";
import { ButtonLink } from "@/components/button-link";
import { buttonVariants } from "@/components/ui/button";
import { isAdminRole, ROLE_LABELS } from "@/lib/auth/roles";
import { requireMembership } from "@/lib/auth/session";
import { myTier } from "@/lib/sales/queries";
import { myAgreement } from "@/lib/agreements/queries";
import { tierLabel } from "@/lib/sales/rates";
import { getCompanyProfile, getTrainingUrl, hasPermission } from "@/lib/settings/queries";
import { cn } from "@/lib/utils";

export const metadata = { title: "More · ContractorCRM" };

export default async function MorePage() {
  const { id, membership, fullName, email } = await requireMembership();
  // Admins can always read the link (they set it), so check the switch as well.
  const [canSeeTraining, managesSales] = await Promise.all([
    hasPermission(membership, "view_training"),
    hasPermission(membership, "manage_sales"),
  ]);
  const [trainingUrl, company, tier, agreement] = await Promise.all([
    canSeeTraining ? getTrainingUrl(membership.companyId) : null,
    getCompanyProfile(membership.companyId),
    myTier(membership, id),
    myAgreement(membership, id),
  ]);

  return (
    <>
      <PageHeader title="More" />
      <div className="grid gap-6 p-4 md:max-w-md md:p-8">
        {company.logoUrl ? (
          <div className="flex h-24 items-center justify-center rounded-xl border bg-white p-3">
            {/* eslint-disable-next-line @next/next/no-img-element -- short-lived signed URL */}
            <img src={company.logoUrl} alt="Company logo" className="max-h-full max-w-full object-contain" />
          </div>
        ) : null}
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
          {tier ? (
            <div>
              <dt className="text-xs text-muted-foreground">Your sales tier</dt>
              <dd className="font-medium break-words">{tierLabel(tier)}</dd>
            </div>
          ) : null}
          {agreement ? (
            <div>
              <dt className="text-xs text-muted-foreground">Your agreement</dt>
              {agreement.state === "preparing" ? (
                <dd className="font-medium">Your agreement is being prepared.</dd>
              ) : (
                <dd className="font-medium break-words">
                  <Link href={`/agreements/${agreement.id}`} className="underline underline-offset-4">
                    {agreement.title}
                  </Link>
                  {agreement.state === "sign"
                    ? ": waiting for your signature"
                    : agreement.state === "waiting_owner"
                      ? ": waiting for an owner to sign"
                      : ": signed"}
                </dd>
              )}
            </div>
          ) : null}
        </dl>
        <ButtonLink href="/team" variant="outline" size="touch" className="justify-between">
          <span className="inline-flex items-center gap-2">
            <UsersIcon aria-hidden />
            Team
          </span>
          <ChevronRightIcon aria-hidden />
        </ButtonLink>
        <ButtonLink href="/crews" variant="outline" size="touch" className="justify-between">
          <span className="inline-flex items-center gap-2">
            <HardHatIcon aria-hidden />
            Crews
          </span>
          <ChevronRightIcon aria-hidden />
        </ButtonLink>
        {trainingUrl ? (
          <a
            href={trainingUrl}
            target="_blank"
            rel="noopener noreferrer"
            className={cn(buttonVariants({ variant: "outline", size: "touch" }), "justify-between")}
          >
            <span className="inline-flex items-center gap-2">
              <GraduationCapIcon aria-hidden />
              Training
            </span>
            <ExternalLinkIcon aria-hidden />
          </a>
        ) : null}
        {isAdminRole(membership.role) || managesSales ? (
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
