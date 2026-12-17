import { SignOutButton } from "@/components/app-shell/sign-out-button";
import { PageHeader } from "@/components/app-shell/page-header";
import { requireMembership } from "@/lib/auth/session";

export const metadata = { title: "More · ContractorCRM" };

const ROLE_LABELS = { owner: "Owner", admin: "Admin", sales: "Sales", office: "Office", crew: "Crew" } as const;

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
        <SignOutButton size="touch" />
      </div>
    </>
  );
}
