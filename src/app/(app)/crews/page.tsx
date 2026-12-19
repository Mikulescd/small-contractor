import { PageHeader } from "@/components/app-shell/page-header";
import { CrewCard } from "@/components/crews/crew-card";
import { CrewNameForm } from "@/components/crews/crew-name-form";
import { requireMembership } from "@/lib/auth/session";
import { canManageCrews, listCrews } from "@/lib/crews/queries";
import { listMembers } from "@/lib/jobs/queries";

export const metadata = { title: "Crews · ContractorCRM" };

export default async function CrewsPage() {
  const me = await requireMembership();
  const [crews, members, canManage] = await Promise.all([
    listCrews(me.membership.companyId),
    listMembers(),
    canManageCrews(me.membership),
  ]);
  const active = crews.filter((c) => !c.retired);
  const retired = crews.filter((c) => c.retired);

  return (
    <>
      <PageHeader title="Crews" back={{ href: "/more", label: "More" }} />
      <div className="grid gap-8 p-4 md:max-w-xl md:p-8">
        {canManage ? (
          <section aria-labelledby="new-crew-heading" className="grid gap-3">
            <div className="grid gap-1">
              <h2 id="new-crew-heading" className="text-lg font-semibold">
                Add a crew
              </h2>
              <p className="text-sm text-muted-foreground">
                Put a crew on a job and everyone on it can see that job. Someone can be on more than one crew.
              </p>
            </div>
            <CrewNameForm />
          </section>
        ) : null}

        <section aria-labelledby="crews-heading" className="grid gap-3">
          <h2 id="crews-heading" className="text-lg font-semibold">
            Crews ({active.length})
          </h2>
          {active.length === 0 ? (
            <p className="text-sm text-muted-foreground">No crews yet.</p>
          ) : (
            <ul className="grid gap-3" aria-label="Crews">
              {active.map((c) => (
                <CrewCard key={c.id} crew={c} members={members} myUserId={me.id} canManage={canManage} />
              ))}
            </ul>
          )}
        </section>

        {canManage && retired.length > 0 ? (
          <section aria-labelledby="retired-heading" className="grid gap-3">
            <div className="grid gap-1">
              <h2 id="retired-heading" className="text-lg font-semibold">
                Retired crews
              </h2>
              <p className="text-sm text-muted-foreground">
                They stay on the jobs they already have, and their members still see those jobs.
              </p>
            </div>
            <ul className="grid gap-3" aria-label="Retired crews">
              {retired.map((c) => (
                <CrewCard key={c.id} crew={c} members={members} myUserId={me.id} canManage={canManage} />
              ))}
            </ul>
          </section>
        ) : null}
      </div>
    </>
  );
}
