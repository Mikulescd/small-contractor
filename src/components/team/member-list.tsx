"use client";

import { useState, useTransition } from "react";

import { changeMemberRole, removeMember } from "@/app/(app)/team/actions";
import { FormMessage } from "@/components/form-field";
import { Button } from "@/components/ui/button";
import { assignableRoles, canManageMember, ROLE_LABELS } from "@/lib/auth/roles";
import type { UserRole } from "@/lib/auth/types";
import type { TeamMember } from "@/lib/team/queries";

type Props = { members: TeamMember[]; myRole: UserRole; myUserId: string };

export function MemberList({ members, myRole, myUserId }: Props) {
  return (
    <ul className="grid gap-3" aria-label="Team members">
      {members.map((m) => (
        <MemberRow
          key={m.id}
          member={m}
          myRole={myRole}
          isSelf={m.userId === myUserId}
        />
      ))}
    </ul>
  );
}

function MemberRow({ member, myRole, isSelf }: { member: TeamMember; myRole: UserRole; isSelf: boolean }) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const name = member.fullName ?? member.email ?? "Unnamed member";
  const manageable = canManageMember(myRole, member.role, isSelf);

  function changeRole(role: UserRole) {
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

  return (
    <li className="grid gap-3 rounded-xl border p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="font-medium break-words">
            {name}
            {isSelf ? <span className="font-normal text-muted-foreground"> (you)</span> : null}
          </p>
          {member.fullName && member.email ? (
            <p className="text-sm break-all text-muted-foreground">{member.email}</p>
          ) : null}
        </div>
        {manageable ? null : <span className="shrink-0 text-sm text-muted-foreground">{ROLE_LABELS[member.role]}</span>}
      </div>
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
      {error ? <FormMessage tone="error">{error}</FormMessage> : null}
    </li>
  );
}
