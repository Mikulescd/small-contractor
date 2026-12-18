import { CheckIcon, XIcon } from "lucide-react";
import { redirect } from "next/navigation";

import { PageHeader } from "@/components/app-shell/page-header";
import { PermissionSwitch } from "@/components/settings/permission-switch";
import {
  fixedPermissions,
  PERMISSION_LABELS,
  SWITCHABLE_PERMISSIONS,
  SWITCHABLE_ROLES,
} from "@/lib/auth/permissions";
import { isAdminRole, ROLE_LABELS } from "@/lib/auth/roles";
import { requireMembership } from "@/lib/auth/session";
import type { UserRole } from "@/lib/auth/types";
import { rolesWithPermission } from "@/lib/settings/queries";

export const metadata = { title: "Settings · ContractorCRM" };

export default async function SettingsPage() {
  const { membership } = await requireMembership();
  if (!isAdminRole(membership.role)) redirect("/more");
  const canEdit = membership.role === "owner";
  const switches = await Promise.all(
    SWITCHABLE_PERMISSIONS.map(async (permission) => ({
      permission,
      roles: await rolesWithPermission(membership.companyId, permission),
    })),
  );

  return (
    <>
      <PageHeader title="Settings" back={{ href: "/more", label: "More" }} />
      <section aria-labelledby="permissions-heading" className="grid gap-4 p-4 md:max-w-4xl md:p-8">
        <div className="grid gap-1">
          <h2 id="permissions-heading" className="text-lg font-semibold">
            User permissions
          </h2>
          <p className="text-sm text-muted-foreground">
            What each role can do in {membership.companyName}.{" "}
            {canEdit ? "Use the switches to change a role." : "Only owners can change the switches."}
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
              {switches.map(({ permission, roles }) => (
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
      </section>
    </>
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
