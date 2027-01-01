"use client";

import { KeyRoundIcon } from "lucide-react";
import { useState, useTransition } from "react";

import { changeMemberRole, removeMember, sendPasswordReset } from "@/app/(app)/team/actions";
import { AgreementPanel, type RepAgreement } from "@/components/agreements/agreement-actions";
import { FormMessage } from "@/components/form-field";
import { Button } from "@/components/ui/button";
import { assignableRoles, canManageMember, isAdminRole, ROLE_LABELS } from "@/lib/auth/roles";
import type { UserRole } from "@/lib/auth/types";
import type { SalesTier } from "@/lib/sales/queries";
import type { TeamMember } from "@/lib/team/queries";

import { MemberJobTitle } from "./member-job-title";
import { MemberPhone } from "./member-phone";
import { TierSelect } from "./tier-select";

type Props = {
  members: TeamMember[];
  myRole: UserRole;
  myUserId: string;
  canResetPasswords: boolean;
  /** Sales tiers to choose from; null for anyone who can't manage them. */
  tiers: SalesTier[] | null;
  tierByUser: Record<string, string>;
  companyId: string;
  /** Each rep's agreements, newest first (only for people who manage sales). */
  agreementsByUser: Record<string, RepAgreement[]>;
  /** The agreement's name when the company has a ready template. */
  agreementName: string | null;
  today: string;
};

export function MemberList({
  members,
  myRole,
  myUserId,
  canResetPasswords,
  tiers,
  tierByUser,
  companyId,
  agreementsByUser,
  agreementName,
  today,
}: Props) {
  return (
    <ul className="grid gap-3" aria-label="Team members">
      {members.map((m) => (
        <MemberRow
          key={m.id}
          member={m}
          myRole={myRole}
          isSelf={m.userId === myUserId}
          canResetPassword={canResetPasswords}
          tiers={tiers}
          tierId={tierByUser[m.userId] ?? null}
          companyId={companyId}
          agreements={agreementsByUser[m.userId] ?? []}
          agreementName={agreementName}
          today={today}
        />
      ))}
    </ul>
  );
}

type RowProps = {
  member: TeamMember;
  myRole: UserRole;
  isSelf: boolean;
  canResetPassword: boolean;
  tiers: SalesTier[] | null;
  tierId: string | null;
  companyId: string;
  agreements: RepAgreement[];
  agreementName: string | null;
  today: string;
};

function MemberRow({
  member,
  myRole,
  isSelf,
  canResetPassword,
  tiers,
  tierId,
  companyId,
  agreements,
  agreementName,
  today,
}: RowProps) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [resetSentTo, setResetSentTo] = useState<string | null>(null);
  const name = member.fullName ?? member.email ?? "Unnamed member";
  const manageable = canManageMember(myRole, member.role, isSelf);

  function changeRole(role: UserRole) {
    const question = `Change ${name} to ${ROLE_LABELS[role]}? Their sales tier is removed.`;
    if (tierId && role !== "sales" && !window.confirm(question)) return;
    setError(null);
    startTransition(async () => {
      const result = await changeMemberRole({ membershipId: member.id, role });
      if (result?.error) setError(result.error);
    });
  }

  function remove() {
    if (!window.confirm(`Remove ${name} from the company? They lose access right away. Their notes and photos stay.`)) {
      return;
    }
    setError(null);
    startTransition(async () => {
      const result = await removeMember(member.id);
      if (result?.error) setError(result.error);
    });
  }

  function resetPassword() {
    if (!window.confirm(`Email ${member.email} a link to choose a new password?`)) return;
    setError(null);
    setResetSentTo(null);
    startTransition(async () => {
      const result = await sendPasswordReset(member.id);
      if ("error" in result) setError(result.error);
      else setResetSentTo(result.sentTo);
    });
  }

  return (
    <li className="grid gap-3 rounded-xl border p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="font-medium break-words">
            {name}
            {isSelf ? <span className="font-normal text-muted-foreground"> (you)</span> : null}
          </p>
          {member.jobTitle ? <p className="text-sm break-words">{member.jobTitle}</p> : null}
          {member.fullName && member.email ? (
            <p className="text-sm break-all text-muted-foreground">{member.email}</p>
          ) : null}
        </div>
        {manageable ? null : <span className="shrink-0 text-sm text-muted-foreground">{ROLE_LABELS[member.role]}</span>}
      </div>
      <MemberPhone membershipId={member.id} name={name} phone={member.phone} canEdit={isSelf || manageable} />
      {isAdminRole(myRole) ? <MemberJobTitle membershipId={member.id} name={name} jobTitle={member.jobTitle} /> : null}
      {manageable ? (
        <div className="grid grid-cols-[1fr_auto] gap-2">
          <select
            aria-label={`Role for ${name}`}
            value={member.role}
            disabled={pending}
            onChange={(e) => changeRole(e.target.value as UserRole)}
            className="h-12 w-full rounded-lg border border-input bg-background px-3 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 md:text-sm"
          >
            {assignableRoles(myRole).map((r) => (
              <option key={r} value={r}>
                {ROLE_LABELS[r]}
              </option>
            ))}
          </select>
          <Button type="button" variant="outline" size="touch" onClick={remove} disabled={pending}>
            Remove
          </Button>
        </div>
      ) : null}
      {tiers && member.role === "sales" ? (
        <>
          <TierSelect
            name={name}
            tiers={tiers}
            tierId={tierId}
            target={{ userId: member.userId }}
            today={today}
            agreementName={agreementName ?? undefined}
          />
          <AgreementPanel
            companyId={companyId}
            userId={member.userId}
            name={name}
            phone={member.phone}
            email={member.email}
            agreements={agreements}
            agreementName={agreementName}
            tiers={tiers}
            tierId={tierId}
            today={today}
          />
        </>
      ) : null}
      {canResetPassword && member.email ? (
        <Button
          type="button"
          variant="outline"
          size="touch"
          aria-label={`Reset password for ${name}`}
          onClick={resetPassword}
          disabled={pending}
        >
          <KeyRoundIcon aria-hidden />
          Reset password
        </Button>
      ) : null}
      {resetSentTo ? (
        <FormMessage tone="success">
          <span className="break-words">Reset link sent to {resetSentTo}.</span>
        </FormMessage>
      ) : null}
      {error ? <FormMessage tone="error">{error}</FormMessage> : null}
    </li>
  );
}
