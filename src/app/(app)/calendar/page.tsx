import { ChevronLeftIcon, ChevronRightIcon } from "lucide-react";

import { PageHeader } from "@/components/app-shell/page-header";
import { ButtonLink } from "@/components/button-link";
import { CalendarGrid } from "@/components/schedule/calendar-grid";
import { CrewFilter } from "@/components/schedule/crew-filter";
import { MySchedule } from "@/components/schedule/my-schedule";
import { isStaffRole } from "@/lib/auth/roles";
import { requireMembership, type CurrentMembership } from "@/lib/auth/session";
import { listCrews } from "@/lib/crews/queries";
import { listMembers } from "@/lib/jobs/queries";
import { addDays, addMonths, formatDays, formatMonth, isDay, monthDays, weekDays } from "@/lib/schedule/dates";
import {
  canScheduleJobs,
  companyToday,
  listJobsNeedingDates,
  listSchedule,
  myScheduleKeys,
} from "@/lib/schedule/queries";

export const metadata = { title: "Calendar · ContractorCRM" };

/** How far ahead "My schedule" looks. */
const MY_DAYS_AHEAD = 90;
const VIEWS = { week: "Week", month: "Month", mine: "My schedule" } as const;
type View = keyof typeof VIEWS;

/** Crew get their own schedule; everyone else the company calendar (RLS limits it to jobs they can see). */
export default async function CalendarPage({ searchParams }: PageProps<"/calendar">) {
  const sp = await searchParams;
  const me = await requireMembership();
  const staff = isStaffRole(me.membership.role);
  const today = await companyToday(me.membership.companyId);
  const view: View = !staff || sp.view === "mine" ? "mine" : sp.view === "month" ? "month" : "week";
  const date = isDay(sp.date) ? sp.date : today;
  const crew = typeof sp.crew === "string" ? sp.crew : "";
  const href = (v: View, d: string) => `/calendar?${new URLSearchParams({ view: v, date: d, ...(crew ? { crew } : {}) })}`;

  return (
    <>
      <PageHeader title={staff ? "Calendar" : "My schedule"} />
      <div className="grid grid-cols-1 gap-4 p-4 md:p-8">
        {staff ? (
          <nav aria-label="Calendar view" className="grid grid-cols-3 gap-2 md:max-w-md">
            {(Object.keys(VIEWS) as View[]).map((v) => (
              <ButtonLink
                key={v}
                href={href(v, date)}
                variant={v === view ? "default" : "outline"}
                size="touch"
                aria-current={v === view ? "page" : undefined}
                className="px-2"
              >
                {VIEWS[v]}
              </ButtonLink>
            ))}
          </nav>
        ) : null}
        {view === "mine" ? (
          <Mine companyId={me.membership.companyId} userId={me.id} today={today} />
        ) : (
          <Office me={me.membership} view={view} date={date} today={today} crew={crew} href={href} />
        )}
      </div>
    </>
  );
}

async function Mine({ companyId, userId, today }: { companyId: string; userId: string; today: string }) {
  const [schedule, mine, crews] = await Promise.all([
    listSchedule(companyId, today, addDays(today, MY_DAYS_AHEAD)),
    myScheduleKeys(companyId, userId),
    listCrews(companyId),
  ]);
  return (
    <MySchedule
      today={today}
      visits={schedule.visits.filter((v) => mine.jobIds.has(v.jobId) || (v.crewId !== null && mine.crewIds.has(v.crewId)))}
      inspections={schedule.inspections.filter((i) => i.kind === "final" && i.inspectorId === userId)}
      crewNames={Object.fromEntries(crews.map((c) => [c.id, c.name]))}
    />
  );
}

type OfficeProps = {
  me: CurrentMembership;
  view: "week" | "month";
  date: string;
  today: string;
  crew: string;
  href: (view: View, date: string) => string;
};

async function Office({ me, view, date, today, crew, href }: OfficeProps) {
  const days = view === "week" ? weekDays(date) : monthDays(date);
  const last = days[days.length - 1];
  const canSchedule = await canScheduleJobs(me);
  const [{ visits, inspections }, crews, members, needDates] = await Promise.all([
    listSchedule(me.companyId, days[0], last),
    listCrews(me.companyId),
    listMembers(),
    canSchedule ? listJobsNeedingDates(me.companyId) : [],
  ]);
  const options = crews.map((c) => ({ id: c.id, name: c.name, retired: c.retired }));
  const [previous, next] =
    view === "week" ? [addDays(date, -7), addDays(date, 7)] : [addMonths(date, -1), addMonths(date, 1)];

  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        <ButtonLink href={href(view, previous)} variant="outline" size="touch" aria-label={`Previous ${view}`}>
          <ChevronLeftIcon aria-hidden />
        </ButtonLink>
        <ButtonLink href={href(view, next)} variant="outline" size="touch" aria-label={`Next ${view}`}>
          <ChevronRightIcon aria-hidden />
        </ButtonLink>
        <ButtonLink href={href(view, today)} variant="outline" size="touch">
          Today
        </ButtonLink>
        <CrewFilter crews={options} selected={crew} />
      </div>
      <h2 className="text-lg font-semibold">{view === "week" ? formatDays(days[0], last) : formatMonth(date)}</h2>
      <CalendarGrid
        view={view}
        days={days}
        month={date.slice(0, 7)}
        today={today}
        visits={crew ? visits.filter((v) => (crew === "none" ? v.crewId === null : v.crewId === crew)) : visits}
        inspections={crew ? [] : inspections}
        needDates={needDates}
        crews={options}
        names={Object.fromEntries(members.map((m) => [m.userId, m.name]))}
        canSchedule={canSchedule}
        weekHrefs={view === "month" ? Object.fromEntries(days.map((d) => [d, href("week", d)])) : {}}
      />
    </>
  );
}
