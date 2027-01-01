import { CheckIcon, XIcon } from "lucide-react";
import { redirect } from "next/navigation";

import { PageHeader } from "@/components/app-shell/page-header";
import { AgreementTemplate, LinkDaysSelect } from "@/components/settings/agreement-template";
import { CancelPeriod } from "@/components/settings/cancel-period";
import { ContractTemplates } from "@/components/settings/contract-templates";
import { CompanyLogo } from "@/components/settings/company-logo";
import { CompanyProfileForm } from "@/components/settings/company-profile-form";
import { CompanyWarranty } from "@/components/settings/company-warranty";
import { CrewReminders } from "@/components/settings/crew-reminders";
import { DocusignForm } from "@/components/settings/docusign-form";
import { PermissionSwitch } from "@/components/settings/permission-switch";
import { PhoneNoticeKinds } from "@/components/settings/phone-notice-kinds";
import { RepsSeeTierSwitch } from "@/components/settings/reps-see-tier-switch";
import { SalesTiers } from "@/components/settings/sales-tiers";
import { ScopeList } from "@/components/settings/scope-list";
import { SettingsMenu } from "@/components/settings/settings-menu";
import { TextWording } from "@/components/settings/text-wording";
import { TrainingLinkForm } from "@/components/settings/training-link-form";
import { WorkerLeadersSwitch } from "@/components/settings/worker-leaders-switch";
import {
  fixedPermissions,
  hasSwitch,
  PERMISSION_LABELS,
  SWITCHABLE_PERMISSIONS,
  SWITCHABLE_ROLES,
} from "@/lib/auth/permissions";
import { getContractorTemplate, getLinkDays } from "@/lib/agreements/queries";
import { getCancelSettings, listContractTemplates } from "@/lib/contracts/templates";
import { isAdminRole, ROLE_LABELS } from "@/lib/auth/roles";
import { requireMembership } from "@/lib/auth/session";
import type { UserRole } from "@/lib/auth/types";
import { listCrews, listCrewWorkers } from "@/lib/crews/queries";
import { listSalesTiers, repsSeeTier, repTiers } from "@/lib/sales/queries";
import { listScopeItems } from "@/lib/scope/queries";
import { companyToday, getTextWording } from "@/lib/schedule/queries";
import {
  getCompanyProfile,
  getCrewSettings,
  getPushKinds,
  getDocusignConfig,
  getTrainingUrl,
  getWarranty,
  hasPermission,
  rolesWithPermission,
} from "@/lib/settings/queries";
import { listTeam } from "@/lib/team/queries";
import { suggestWarrantySlug } from "@/lib/files/warranty";
import { requestOrigin } from "@/lib/request-origin";
import { CREW_NOTICE_KINDS, SALES_NOTICE_KINDS } from "@/lib/notices/kinds";

export const metadata = { title: "Settings · ContractorCRM" };

export default async function SettingsPage() {
  const { membership } = await requireMembership();
  const [managesSales, managesCredentials] = await Promise.all([
    hasPermission(membership, "manage_sales"),
    hasPermission(membership, "manage_credentials"),
  ]);
  if (!isAdminRole(membership.role)) {
    if (!managesSales) redirect("/more");
    // Office with the sales switch on: just that menu.
    return (
      <>
        <PageHeader title="Settings" back={{ href: "/more", label: "More" }} />
        <div className="grid gap-4 p-4 md:max-w-4xl md:p-8">
          <SalesMenu companyId={membership.companyId} canEditNotices={false} />
        </div>
      </>
    );
  }
  const canEdit = membership.role === "owner";
  const [switches, trainingUrl, docusign, company, crewSettings, crews, crewWorkers, wording, warranty, origin] = await Promise.all([
    Promise.all(
      SWITCHABLE_PERMISSIONS.map(async (permission) => ({
        permission,
        roles: await rolesWithPermission(membership.companyId, permission),
      })),
    ),
    getTrainingUrl(membership.companyId),
    managesCredentials ? getDocusignConfig(membership.companyId) : null,
    getCompanyProfile(membership.companyId),
    getCrewSettings(membership.companyId),
    listCrews(membership.companyId),
    listCrewWorkers(membership.companyId),
    getTextWording(membership.companyId),
    getWarranty(membership.companyId),
    requestOrigin(),
  ]);

  const workerLeaders = crews.flatMap((c) => {
    const leader = crewWorkers.find((w) => `worker:${w.id}` === c.leaderKey);
    return leader ? [`${leader.name} (${c.name})`] : [];
  });

  return (
    <>
      <PageHeader title="Settings" back={{ href: "/more", label: "More" }} />
      <div className="grid gap-4 p-4 md:max-w-4xl md:p-8">
        <SettingsMenu title="Company profile" description="Name, contact details, logo, details for documents and the warranty page">
          <CompanyLogo companyId={membership.companyId} url={company.logoUrl} />
          <CompanyProfileForm
            profile={{
              name: company.name,
              phone: company.phone ?? "",
              email: company.email ?? "",
              legalName: company.legalName ?? "",
              address: company.address ?? "",
              licenseNumber: company.licenseNumber ?? "",
              warrantyUrl: company.warrantyUrl ?? "",
            }}
          />
          <CompanyWarranty
            companyId={membership.companyId}
            origin={origin}
            slug={warranty.slug}
            suggestedSlug={suggestWarrantySlug(company.name)}
            versions={warranty.versions}
          />
        </SettingsMenu>
        <SettingsMenu title="User permissions" description="What each role can see and do">
          <div className="grid gap-2 text-sm text-muted-foreground">
            <p>{canEdit ? "Use the switches to change a role." : "Only owners can change the switches."}</p>
            <p>
              Someone&apos;s own jobs are the ones they&apos;re assigned to or the sales rep for. Their own contacts are
              the customers on those jobs, plus contacts they added.
            </p>
          </div>
          <div className="grid items-start gap-4 md:grid-cols-2">
            <RoleCard role="owner">
              {SWITCHABLE_PERMISSIONS.map((p) => (
                <PermissionLine key={p} label={PERMISSION_LABELS[p]} allowed />
              ))}
            </RoleCard>
            {SWITCHABLE_ROLES.map((role) => (
              <RoleCard key={role} role={role}>
                {switches
                  .filter(({ permission }) => hasSwitch(role, permission))
                  .map(({ permission, roles }) => (
                    <li key={permission} className="border-t pt-2">
                      <PermissionSwitch
                        role={role}
                        permission={permission}
                        allowed={roles.includes(role)}
                        canEdit={canEdit}
                      />
                    </li>
                  ))}
              </RoleCard>
            ))}
          </div>
        </SettingsMenu>
        <SettingsMenu title="Crew settings" description="Crew leaders, text messages, reminders and phone notices">
          <section aria-labelledby="crew-leaders-heading" className="grid gap-2">
            <h3 id="crew-leaders-heading" className="font-semibold">
              Crew leaders
            </h3>
            <WorkerLeadersSwitch allowed={crewSettings.workerLeadersAllowed} leading={workerLeaders} />
          </section>
          <section aria-labelledby="text-wording-heading" className="grid grid-cols-1 gap-4 border-t pt-4">
            <div className="grid gap-1">
              <h3 id="text-wording-heading" className="font-semibold">
                Text messages
              </h3>
              <p className="text-sm text-muted-foreground">
                What the text buttons on a job&apos;s work dates fill in. Job details in {"{ }"} are filled in for each job.
              </p>
            </div>
            <TextWording audience="leaders" saved={wording.leaders} companyName={membership.companyName} />
            <TextWording audience="crew" saved={wording.crew} companyName={membership.companyName} />
          </section>
          <section aria-labelledby="crew-reminders-heading" className="grid gap-4 border-t pt-4">
            <div className="grid gap-1">
              <h3 id="crew-reminders-heading" className="font-semibold">
                Crew reminders
              </h3>
              <p className="text-sm text-muted-foreground">
                Reminders go to the Notices tab, counting back from each visit&apos;s first day, in your company&apos;s time zone. Nothing is sent until a time zone is set. At each time the crew leader is reminded to text the crew, and the person chosen on the job (or the owners) to text the sales rep and crew leader.
              </p>
            </div>
            <CrewReminders reminders={crewSettings.reminders} timeZone={crewSettings.timeZone} />
          </section>
          <section aria-labelledby="phone-notices-heading" className="grid gap-2 border-t pt-4">
            <div className="grid gap-1">
              <h3 id="phone-notices-heading" className="font-semibold">
                Phone notices
              </h3>
              <p className="text-sm text-muted-foreground">
                Which notices also go to the phones of people who turned on phone notices. All of them still show in the
                Notices tab. Lock screens show the date and time, never the customer or address.
              </p>
            </div>
            <PhoneNoticeKinds kinds={crewSettings.pushKinds} shown={CREW_NOTICE_KINDS} canEdit={isAdminRole(membership.role)} />
          </section>
        </SettingsMenu>
        {managesSales ? <SalesMenu companyId={membership.companyId} canEditNotices /> : null}
        {managesCredentials ? (
          <SettingsMenu title="Third-party credentials" description="Keys for services like DocuSign">
            <p className="text-sm text-muted-foreground">
              The private key is stored encrypted and never shown again. Owners choose whether admins can change it, in
              User permissions.
            </p>
            <DocusignForm saved={docusign} />
          </SettingsMenu>
        ) : null}
        <SettingsMenu title="Education link" description="Your training curriculum website">
          <p className="text-sm text-muted-foreground">
            Adds a Training button under More. Choose which roles see it in User permissions. Leave blank to remove it.
          </p>
          <TrainingLinkForm url={trainingUrl ?? ""} />
        </SettingsMenu>
      </div>
    </>
  );
}

/** Only for people who manage sales settings (RLS gives others nothing). */
/** `canEditNotices`: owners and admins change which notices go to phones (the setting is the company's). */
async function SalesMenu({ companyId, canEditNotices }: { companyId: string; canEditNotices: boolean }) {
  const [tiers, tierByUser, team, seeTier, template, linkDays, today, pushKinds, scopeItems, contracts, cancel] = await Promise.all([
    listSalesTiers(companyId),
    repTiers(companyId),
    listTeam(companyId),
    repsSeeTier(companyId),
    getContractorTemplate(companyId),
    getLinkDays(companyId),
    companyToday(companyId),
    getPushKinds(companyId),
    listScopeItems(companyId),
    listContractTemplates(companyId),
    getCancelSettings(companyId),
  ]);
  const reps: Record<string, string[]> = {};
  for (const m of team) {
    const tierId = tierByUser[m.userId];
    if (tierId) (reps[tierId] ??= []).push(m.fullName ?? m.email ?? "Unnamed member");
  }
  return (
    <SettingsMenu title="Sales settings" description="Sales rep tiers, commission rates, agreements, the scope list and customer contracts">
      <p className="text-sm text-muted-foreground">
        Each tier has a commission rate, and each sales rep has one tier. Choose a rep&apos;s tier on the Team page or
        when inviting them. Owners choose who else can manage this, in User permissions.
      </p>
      <SalesTiers tiers={tiers} reps={reps} agreementsOn={template?.ready ?? false} today={today} />
      <section aria-labelledby="reps-see-tier-heading" className="grid gap-2 border-t pt-4">
        <h3 id="reps-see-tier-heading" className="font-semibold">
          What sales reps see
        </h3>
        <RepsSeeTierSwitch on={seeTier} />
        <p className="text-sm text-muted-foreground">They see it under More. They never see anyone else&apos;s.</p>
      </section>
      <section aria-labelledby="agreement-heading" className="grid gap-2 border-t pt-4">
        <div className="grid gap-1">
          <h3 id="agreement-heading" className="font-semibold">
            {template?.name ?? "Independent Contractor Agreement"}
          </h3>
          <p className="text-sm text-muted-foreground">
            Once it&apos;s ready, new sales reps and reps whose tier or rate changes get it to sign on their phone, then an
            owner signs. Their tier changes once both have signed. Reps who were here before aren&apos;t asked; you can
            attach a copy they signed on paper on the Team page.
          </p>
        </div>
        <AgreementTemplate
          companyId={companyId}
          template={
            template
              ? {
                  id: template.id,
                  name: template.name,
                  pageCount: template.pages.length,
                  boxCount: template.fields.length,
                  ready: template.ready,
                  used: template.used,
                }
              : null
          }
        />
      </section>
      <section aria-labelledby="link-days-heading" className="grid gap-2 border-t pt-4">
        <div className="grid gap-1">
          <h3 id="link-days-heading" className="font-semibold">
            Signing links
          </h3>
          <p className="text-sm text-muted-foreground">
            How long a link to sign, sent by text or email, keeps working.
          </p>
        </div>
        <LinkDaysSelect days={linkDays} />
      </section>
      <section aria-labelledby="scope-list-heading" className="grid gap-2 border-t pt-4">
        <div className="grid gap-1">
          <h3 id="scope-list-heading" className="font-semibold">
            Scope list
          </h3>
          <p className="text-sm text-muted-foreground">
            The work a rep can pick on a job&apos;s contract details. Each item can offer choices, ask for a number and
            ask for a short text.
          </p>
        </div>
        <ScopeList items={scopeItems} />
      </section>
      <section aria-labelledby="customer-contracts-heading" className="grid gap-2 border-t pt-4">
        <div className="grid gap-1">
          <h3 id="customer-contracts-heading" className="font-semibold">
            Customer contracts
          </h3>
          <p className="text-sm text-muted-foreground">
            The PDFs a customer signs for a job, filled in from the job&apos;s contract details. A job gets every contract
            used for its kind, in this order.
          </p>
        </div>
        <ContractTemplates
          companyId={companyId}
          templates={contracts.map((c) => ({
            id: c.id,
            name: c.name,
            appliesTo: c.appliesTo,
            pageCount: c.pages.length,
            boxCount: c.fields.length,
            ready: c.ready,
            used: c.used,
          }))}
        />
      </section>
      <section aria-labelledby="cancel-period-heading" className="grid gap-2 border-t pt-4">
        <div className="grid gap-1">
          <h3 id="cancel-period-heading" className="font-semibold">
            Cancel period
          </h3>
          <p className="text-sm text-muted-foreground">
            The last day a customer can cancel prints on contracts with a cancel-by box. It&apos;s counted from the day Owner
            1 signs, skipping Sundays and holidays.
          </p>
        </div>
        <CancelPeriod settings={cancel} />
      </section>
      <section aria-labelledby="sales-phone-notices-heading" className="grid gap-2 border-t pt-4">
        <div className="grid gap-1">
          <h3 id="sales-phone-notices-heading" className="font-semibold">
            Phone notices
          </h3>
          <p className="text-sm text-muted-foreground">
            Which sales and agreement notices also go to the phones of people who turned on phone notices. All of them
            still show in the Notices tab.{canEditNotices ? "" : " Owners and admins change these."}
          </p>
        </div>
        <PhoneNoticeKinds
          kinds={pushKinds}
          shown={SALES_NOTICE_KINDS}
          canEdit={canEditNotices}
          label="Kinds of sales phone notices"
        />
      </section>
    </SettingsMenu>
  );
}

function RoleCard({ role, children }: { role: UserRole; children: React.ReactNode }) {
  return (
    <section aria-labelledby={`role-${role}`} className="grid gap-3 rounded-xl border p-4">
      <h3 id={`role-${role}`} className="font-semibold">
        {ROLE_LABELS[role]}
      </h3>
      <ul className="grid gap-2 text-sm">
        {fixedPermissions(role).map((p) => (
          <PermissionLine key={p.label} {...p} />
        ))}
        {children}
      </ul>
    </section>
  );
}

function PermissionLine({ label, allowed }: { label: string; allowed: boolean }) {
  const Icon = allowed ? CheckIcon : XIcon;
  return (
    <li className={allowed ? "flex gap-2" : "flex gap-2 text-muted-foreground"}>
      <Icon className="mt-0.5 size-4 shrink-0" aria-hidden />
      <span>
        <span className="sr-only">{allowed ? "Can: " : "Can't: "}</span>
        {label}
      </span>
    </li>
  );
}
