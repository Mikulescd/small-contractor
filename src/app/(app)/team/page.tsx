import type { RepAgreement } from "@/components/agreements/agreement-actions";
import { PageHeader } from "@/components/app-shell/page-header";
import { InviteForm } from "@/components/team/invite-form";
import { MemberList } from "@/components/team/member-list";
import { PendingInvites } from "@/components/team/pending-invites";
import { getContractorTemplate, listAgreements } from "@/lib/agreements/queries";
import { assignableRoles, isAdminRole } from "@/lib/auth/roles";
import { requireMembership } from "@/lib/auth/session";
import { inviteTiers, listSalesTiers, repTiers } from "@/lib/sales/queries";
import { todayIn } from "@/lib/schedule/dates";
import { companyTimeZone, companyToday } from "@/lib/schedule/queries";
import { hasPermission } from "@/lib/settings/queries";
import { listInvites, listTeam } from "@/lib/team/queries";

export const metadata = { title: "Team · ContractorCRM" };

export default async function TeamPage() {
  const me = await requireMembership();
  const { role, companyId } = me.membership;
  const admin = isAdminRole(role);
  const managesSales = await hasPermission(me.membership, "manage_sales");
  const [members, invites, canResetPasswords, allTiers, tierByUser, tierByInvite, template, agreements, today, zone] = await Promise.all([
    listTeam(companyId),
    admin ? listInvites(companyId) : [],
    hasPermission(me.membership, "send_password_reset"),
    managesSales ? listSalesTiers(companyId) : [],
    managesSales ? repTiers(companyId) : {},
    managesSales ? inviteTiers(companyId) : {},
    managesSales ? getContractorTemplate(companyId) : null,
    managesSales ? listAgreements(companyId) : [],
    companyToday(companyId),
    companyTimeZone(companyId),
  ]);
  const agreementsByUser: Record<string, RepAgreement[]> = {};
  for (const a of agreements) {
    (agreementsByUser[a.userId] ??= []).push({
      id: a.id,
      title: a.title,
      status: a.status,
      effectiveDate: a.effectiveDate,
      tierName: a.tierName,
      source: a.source,
      // Signed in the app: the day the owner signed (both had then). Attached: the day it was attached.
      signedDate:
        a.status !== "signed" ? null : todayIn(zone, new Date(a.source === "upload" ? a.createdAt : (a.ownerSignedAt ?? a.createdAt))),
      createdAt: a.createdAt,
    });
  }
  // Null hides tiers and rates.
  const tiers = managesSales ? allTiers.filter((t) => !t.retired) : null;

  return (
    <>
      <PageHeader title="Team" back={{ href: "/more", label: "More" }} />
      <div className="grid gap-8 p-4 md:max-w-xl md:p-8">
        {admin ? (
          <section aria-labelledby="invite-heading" className="grid gap-3">
            <div className="grid gap-1">
              <h2 id="invite-heading" className="text-lg font-semibold">
                Invite someone
              </h2>
              <p className="text-sm text-muted-foreground">
                You&apos;ll get a link to text or email them. They sign up with that email and join your company. If the
                email or phone matches someone on your crews without a login, their login takes that person&apos;s place.
              </p>
            </div>
            <InviteForm roles={assignableRoles(role)} tiers={tiers ?? []} />
          </section>
        ) : null}

        {admin ? (
          <section aria-labelledby="invites-heading" className="grid gap-3">
            <h2 id="invites-heading" className="text-lg font-semibold">
              Open invites
            </h2>
            <PendingInvites invites={invites} tiers={tiers} tierByInvite={tierByInvite} />
          </section>
        ) : null}

        <section aria-labelledby="members-heading" className="grid gap-3">
          <h2 id="members-heading" className="text-lg font-semibold">
            Members ({members.length})
          </h2>
          <MemberList
            members={members}
            myRole={role}
            myUserId={me.id}
            canResetPasswords={canResetPasswords}
            tiers={tiers}
            tierByUser={tierByUser}
            companyId={companyId}
            agreementsByUser={agreementsByUser}
            agreementName={template?.ready ? template.name : null}
            today={today}
          />
        </section>
      </div>
    </>
  );
}
