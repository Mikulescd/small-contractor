"use server";

import { z } from "zod";

import { setInviteTier } from "@/app/(app)/settings/sales-actions";
import { assignableRoles, canManageMember, isAdminRole } from "@/lib/auth/roles";
import { requireMembership } from "@/lib/auth/session";
import { requestOrigin } from "@/lib/request-origin";
import { revalidateApp } from "@/lib/revalidate";
import { hasPermission } from "@/lib/settings/queries";
import { createEmailLinkClient, emailLinkTarget } from "@/lib/supabase/email-links";
import { createClient } from "@/lib/supabase/server";
import { inviteErrorMessage } from "@/lib/team/errors";
import { teammateConflict } from "@/lib/team/queries";
import { inviteUrl, newInviteToken } from "@/lib/team/tokens";
import {
  changeRoleSchema,
  inviteSchema,
  memberJobTitleSchema,
  memberPhoneSchema,
  type ChangeRoleInput,
  type InviteInput,
  type MemberJobTitleInput,
  type MemberPhoneInput,
} from "@/lib/validation/team";

export type TeamActionResult = { error: string } | undefined;
export type InviteLinkResult = { error: string; field?: "phone" | "email" } | { link: string; email: string; warning?: string };

const NOT_ALLOWED = { error: "You don't have permission to do that." };
const INVITE_DAYS = 7;

async function requireTeamAdmin() {
  const me = await requireMembership();
  return isAdminRole(me.membership.role) ? me : null;
}

function newExpiry() {
  return new Date(Date.now() + INVITE_DAYS * 24 * 60 * 60 * 1000).toISOString();
}

/** Creates an invite (or refreshes the open one for that email) and returns the link to share. */
export async function createInvite(input: InviteInput): Promise<InviteLinkResult> {
  const me = await requireTeamAdmin();
  if (!me) return NOT_ALLOWED;
  const parsed = inviteSchema.safeParse(input);
  if (!parsed.success) return { error: "Check the highlighted fields." };
  if (!assignableRoles(me.membership.role).includes(parsed.data.role)) return NOT_ALLOWED;
  const taken = await teammateConflict(me.membership.companyId, parsed.data);
  if (taken) return taken;

  const { token, hash } = newInviteToken();
  const supabase = await createClient();
  const { data: invite, error } = await supabase
    .from("invitations")
    .upsert(
      {
        company_id: me.membership.companyId,
        email: parsed.data.email,
        phone: parsed.data.phone || null,
        role: parsed.data.role,
        token_hash: hash,
        expires_at: newExpiry(),
      },
      { onConflict: "company_id,email" },
    )
    .select("id")
    .single();
  if (error) return { error: inviteErrorMessage(error) };

  // People who can't see tiers can't pick one, so an earlier choice stays. The invite works without it.
  const tier =
    parsed.data.role === "sales" && (await hasPermission(me.membership, "manage_sales"))
      ? await setInviteTier(invite.id, parsed.data.tierId || null)
      : undefined;

  revalidateApp();
  return {
    link: inviteUrl(await requestOrigin(), token),
    email: parsed.data.email,
    warning: tier?.error ? `The invite is ready, but its sales tier wasn't saved: ${tier.error}` : undefined,
  };
}

/**
 * Invites someone who's on crews without a login, using the email on their entry. When they join,
 * their login takes the entry's place (accept_invitation, migration 0018).
 */
export async function inviteCrewWorker(workerId: string): Promise<InviteLinkResult> {
  const me = await requireTeamAdmin();
  if (!me || !z.uuid().safeParse(workerId).success) return NOT_ALLOWED;
  const companyId = me.membership.companyId;

  const supabase = await createClient();
  const { data: worker } = await supabase
    .from("crew_workers")
    .select("email, phone")
    .eq("company_id", companyId)
    .eq("id", workerId)
    .maybeSingle();
  if (!worker) return { error: "That person is no longer in the list." };
  if (!worker.email) return { error: "Add their email first." };
  const email = worker.email.toLowerCase();
  const taken = await teammateConflict(companyId, { phone: worker.phone ?? "", email });
  if (taken) return { error: `${taken.error} Edit this entry first.` };

  const { token, hash } = newInviteToken();
  const values = { token_hash: hash, expires_at: newExpiry(), crew_worker_id: workerId };
  // An open invite for this email keeps its role; it just gets a new link.
  const { data: updated, error: updateError } = await supabase
    .from("invitations")
    .update(values)
    .eq("company_id", companyId)
    .eq("email", email)
    .select("id");
  if (updateError) return { error: inviteErrorMessage(updateError) };
  if (!updated.length) {
    const { error } = await supabase
      .from("invitations")
      .insert({ ...values, company_id: companyId, email, role: "crew" });
    if (error) return { error: inviteErrorMessage(error) };
  }
  // If their email was corrected after an earlier invite, that link shouldn't work anymore.
  await supabase
    .from("invitations")
    .delete()
    .eq("company_id", companyId)
    .eq("crew_worker_id", workerId)
    .neq("email", email);

  revalidateApp();
  return { link: inviteUrl(await requestOrigin(), token), email };
}

/** Replaces an invite's link (the old one stops working) and gives it 7 more days. */
export async function newInviteLink(invitationId: string): Promise<InviteLinkResult> {
  const me = await requireTeamAdmin();
  if (!me) return NOT_ALLOWED;
  if (!z.uuid().safeParse(invitationId).success) return NOT_ALLOWED;

  const { token, hash } = newInviteToken();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("invitations")
    .update({ token_hash: hash, expires_at: newExpiry() })
    .eq("company_id", me.membership.companyId)
    .eq("id", invitationId)
    .select("email")
    .maybeSingle();
  if (error) return { error: inviteErrorMessage(error) };
  if (!data) return { error: "That invite no longer exists." };

  revalidateApp();
  return { link: inviteUrl(await requestOrigin(), token), email: data.email };
}

export async function cancelInvite(invitationId: string): Promise<TeamActionResult> {
  const me = await requireTeamAdmin();
  if (!me) return NOT_ALLOWED;
  if (!z.uuid().safeParse(invitationId).success) return NOT_ALLOWED;

  const supabase = await createClient();
  const { error } = await supabase
    .from("invitations")
    .delete()
    .eq("company_id", me.membership.companyId)
    .eq("id", invitationId);
  if (error) return { error: inviteErrorMessage(error) };
  revalidateApp();
}

/** Loads a member of my company and checks I'm allowed to manage them. */
async function managedMember(membershipId: string) {
  const me = await requireTeamAdmin();
  if (!me) return null;
  const supabase = await createClient();
  const { data } = await supabase
    .from("memberships")
    .select("id, user_id, role")
    .eq("company_id", me.membership.companyId)
    .eq("id", membershipId)
    .maybeSingle();
  if (!data || !canManageMember(me.membership.role, data.role, data.user_id === me.id)) return null;
  return { me, member: data, supabase };
}

function memberErrorMessage(error: { code?: string; message?: string }) {
  if (error.message?.includes("at least one owner")) return "A company must keep at least one owner.";
  if (error.message?.includes("owner role")) return "Only owners can give or take away the owner role.";
  return "Couldn't save. Please try again.";
}

export async function changeMemberRole(input: ChangeRoleInput): Promise<TeamActionResult> {
  const parsed = changeRoleSchema.safeParse(input);
  if (!parsed.success) return NOT_ALLOWED;
  const ctx = await managedMember(parsed.data.membershipId);
  if (!ctx || !assignableRoles(ctx.me.membership.role).includes(parsed.data.role)) return NOT_ALLOWED;

  const { error } = await ctx.supabase
    .from("memberships")
    .update({ role: parsed.data.role })
    .eq("company_id", ctx.me.membership.companyId)
    .eq("id", ctx.member.id);
  if (error) return { error: memberErrorMessage(error) };
  revalidateApp();
}

/** My own number, or someone I manage (RLS allows the same people). Blank removes it. */
export async function saveMemberPhone(membershipId: string, input: MemberPhoneInput): Promise<TeamActionResult> {
  const me = await requireMembership();
  const parsed = memberPhoneSchema.safeParse(input);
  if (!z.uuid().safeParse(membershipId).success) return NOT_ALLOWED;
  if (!parsed.success) return { error: "Check the phone number." };

  const supabase = await createClient();
  const { data: member } = await supabase
    .from("memberships")
    .select("user_id, role")
    .eq("company_id", me.membership.companyId)
    .eq("id", membershipId)
    .maybeSingle();
  if (!member) return NOT_ALLOWED;
  const isSelf = member.user_id === me.id;
  if (!isSelf && !canManageMember(me.membership.role, member.role, false)) return NOT_ALLOWED;

  const { data, error } = await supabase
    .from("memberships")
    .update({ phone: parsed.data.phone || null })
    .eq("company_id", me.membership.companyId)
    .eq("id", membershipId)
    .select("id");
  // TM409 = memberships_phone_guard: a teammate has this number.
  if (error?.code === "TM409") {
    const taken = await teammateConflict(me.membership.companyId, { phone: parsed.data.phone, email: "" }, membershipId);
    return { error: taken?.error ?? "Someone on your team already has this phone number." };
  }
  if (error || !data.length) return { error: "Couldn't save. Please try again." };
  revalidateApp();
}

/** Owners and admins set anyone's job title (the database allows nobody else). Blank removes it. */
export async function saveMemberJobTitle(membershipId: string, input: MemberJobTitleInput): Promise<TeamActionResult> {
  const me = await requireTeamAdmin();
  if (!me || !z.uuid().safeParse(membershipId).success) return NOT_ALLOWED;
  const parsed = memberJobTitleSchema.safeParse(input);
  if (!parsed.success) return { error: "Check the job title." };

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("memberships")
    .update({ job_title: parsed.data.jobTitle || null })
    .eq("company_id", me.membership.companyId)
    .eq("id", membershipId)
    .select("id");
  if (error || !data.length) return { error: "Couldn't save. Please try again." };
  revalidateApp();
}

/** Takes away their access. Their notes, photos and jobs stay; jobs they were assigned lose them. */
export async function removeMember(membershipId: string): Promise<TeamActionResult> {
  if (!z.uuid().safeParse(membershipId).success) return NOT_ALLOWED;
  const ctx = await managedMember(membershipId);
  if (!ctx) return NOT_ALLOWED;

  const { error } = await ctx.supabase
    .from("memberships")
    .delete()
    .eq("company_id", ctx.me.membership.companyId)
    .eq("id", ctx.member.id);
  if (error) return { error: memberErrorMessage(error) };
  revalidateApp();
}

/**
 * Emails a teammate a link to choose a new password. Needs the "send password resets" permission
 * (Settings). The sender never sees the link or the password.
 */
export async function sendPasswordReset(membershipId: string): Promise<{ error: string } | { sentTo: string }> {
  const me = await requireMembership();
  if (!z.uuid().safeParse(membershipId).success) return NOT_ALLOWED;
  if (!(await hasPermission(me.membership, "send_password_reset"))) return NOT_ALLOWED;

  const supabase = await createClient();
  const { data: member } = await supabase
    .from("memberships")
    .select("email")
    .eq("company_id", me.membership.companyId)
    .eq("id", membershipId)
    .maybeSingle();
  if (!member?.email) return { error: "There's no email on file for this person." };

  const { error } = await createEmailLinkClient().auth.resetPasswordForEmail(member.email, {
    redirectTo: await emailLinkTarget("/reset-password"),
  });
  if (error) {
    console.error("Teammate password reset email failed:", error.code, error.message);
    if (error.status === 429) return { error: "Too many emails sent recently. Wait a while, then try again." };
    return { error: "Couldn't send the email. Please try again later." };
  }
  return { sentTo: member.email };
}
