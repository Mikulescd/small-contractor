import { Suspense } from "react";

import { SignOutButton } from "@/components/app-shell/sign-out-button";
import { ButtonLink } from "@/components/button-link";
import { AcceptInviteButton } from "@/components/team/accept-invite-button";
import { ROLE_LABELS } from "@/lib/auth/roles";
import { getCurrentMembership, getCurrentUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";

export const metadata = { title: "Team invite · ContractorCRM" };

export default function InvitePage({ params }: PageProps<"/invite/[token]">) {
  return (
    <main className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center gap-8 px-5 py-10">
      <p className="text-center text-2xl font-semibold tracking-tight">ContractorCRM</p>
      <Suspense>
        <Invite params={params} />
      </Suspense>
    </main>
  );
}

/** Title, a muted explanation, then full-width actions. */
function Notice({ title, children, actions }: { title: string; children: React.ReactNode; actions?: React.ReactNode }) {
  return (
    <div className="grid gap-4">
      <div className="grid gap-2">
        <h1 className="text-xl font-semibold">{title}</h1>
        <div className="text-sm text-muted-foreground">{children}</div>
      </div>
      {actions ? <div className="grid gap-3">{actions}</div> : null}
    </div>
  );
}

async function Invite({ params }: { params: PageProps<"/invite/[token]">["params"] }) {
  const { token } = await params;
  const supabase = await createClient();
  const { data } = await supabase.rpc("get_invitation", { p_token: token });
  const invite = data?.[0];

  if (!invite) {
    return (
      <Notice title="This invite link doesn't work">
        <p>It may have been cancelled or replaced by a newer link. Ask the person who invited you to send a new one.</p>
      </Notice>
    );
  }
  if (invite.expired) {
    return (
      <Notice title="This invite has expired">
        <p>Invites work for 7 days. Ask the person who invited you to send a new link.</p>
      </Notice>
    );
  }

  const role = ROLE_LABELS[invite.role];
  const title = `Join ${invite.company_name}`;
  const user = await getCurrentUser();
  const nextHere = encodeURIComponent(`/invite/${token}`);

  if (!user) {
    return (
      <Notice
        title={title}
        actions={
          <>
            <ButtonLink href={`/signup?email=${encodeURIComponent(invite.email)}`} size="touch">
              Create account
            </ButtonLink>
            <ButtonLink href={`/login?next=${nextHere}`} variant="outline" size="touch">
              I already have an account
            </ButtonLink>
          </>
        }
      >
        <p>
          You&apos;ve been invited as <span className="font-medium text-foreground">{role}</span>. Use{" "}
          <span className="font-medium break-all text-foreground">{invite.email}</span> to sign up or log in.
        </p>
      </Notice>
    );
  }

  if (user.email?.toLowerCase() !== invite.email) {
    return (
      <Notice title={title} actions={<SignOutButton size="touch" />}>
        <p>
          This invite is for <span className="font-medium break-all text-foreground">{invite.email}</span>, but
          you&apos;re logged in as <span className="font-medium break-all text-foreground">{user.email}</span>. Log out,
          then open the link again and use the invited email.
        </p>
      </Notice>
    );
  }

  const membership = await getCurrentMembership();
  if (membership) {
    return (
      <Notice
        title={title}
        actions={
          <ButtonLink href="/jobs" variant="outline" size="touch">
            Go to {membership.companyName}
          </ButtonLink>
        }
      >
        <p>
          You&apos;re already in <span className="font-medium text-foreground">{membership.companyName}</span>. This
          email already belongs to another company, and being in two companies isn&apos;t supported yet.
        </p>
      </Notice>
    );
  }

  return (
    <Notice
      title={title}
      actions={<AcceptInviteButton invitationId={invite.id} companyName={invite.company_name} />}
    >
      <p>
        You&apos;ve been invited as <span className="font-medium text-foreground">{role}</span>.
      </p>
    </Notice>
  );
}
