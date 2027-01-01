import {
  BadgePercentIcon,
  BellIcon,
  CalendarClockIcon,
  CalendarXIcon,
  FileCheckIcon,
  FileSignatureIcon,
  FileXIcon,
  MessageSquareIcon,
} from "lucide-react";

import { PageHeader } from "@/components/app-shell/page-header";
import { LocalTime } from "@/components/local-time";
import { MarkAllRead } from "@/components/notices/mark-all-read";
import { PhoneNotices } from "@/components/notices/phone-notices";
import { requireMembership } from "@/lib/auth/session";
import { NOTICE_LABELS, type NoticeKind } from "@/lib/notices/kinds";
import { getNotices } from "@/lib/notices/queries";
import { cn } from "@/lib/utils";

import { openNotice } from "./actions";

export const metadata = { title: "Notices · ContractorCRM" };

const ICONS: Record<NoticeKind, typeof BellIcon> = {
  scheduled: CalendarClockIcon,
  changed: CalendarClockIcon,
  cancelled: CalendarXIcon,
  reminder: BellIcon,
  text_crew: MessageSquareIcon,
  text_leaders: MessageSquareIcon,
  choose_tier: BadgePercentIcon,
  sign_agreement: FileSignatureIcon,
  countersign: FileSignatureIcon,
  agreement_signed: FileCheckIcon,
  agreement_declined: FileXIcon,
  contract_sign: FileSignatureIcon,
  contract_signed: FileCheckIcon,
};

export default async function NoticesPage({ searchParams }: PageProps<"/notices">) {
  const { membership } = await requireMembership();
  const [sp, notices] = await Promise.all([searchParams, getNotices(membership.companyId)]);
  const unread = notices.filter((n) => !n.read).length;

  return (
    <>
      <PageHeader title="Notices">
        {unread > 0 ? (
          <MarkAllRead />
        ) : null}
      </PageHeader>
      <div className="grid grid-cols-1 gap-3 p-4 md:max-w-2xl md:p-8">
        <PhoneNotices />
        {sp.gone ? (
          <p role="status" className="rounded-lg border bg-muted p-3 text-sm">
            You can no longer open that job.
          </p>
        ) : null}
        {notices.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            No notices yet. You&apos;ll see them here when your work is scheduled, changed or cancelled, and at reminder
            times.
          </p>
        ) : (
          <ul className="grid grid-cols-1 gap-2" aria-label="Notices">
            {notices.map((n) => {
              const Icon = ICONS[n.kind];
              return (
                <li key={n.id}>
                  <form action={openNotice.bind(null, n.id)}>
                    <button
                      type="submit"
                      aria-label={`${n.read ? "" : "Unread: "}${NOTICE_LABELS[n.kind]}, ${n.title}`}
                      className={cn(
                        "grid w-full grid-cols-[auto_1fr] gap-3 rounded-xl border p-4 text-left hover:bg-muted/60",
                        !n.read && "border-primary/40 bg-primary/5",
                      )}
                    >
                      <Icon className="mt-0.5 size-5 text-muted-foreground" aria-hidden />
                      <span className="grid min-w-0 gap-1">
                        <span className="flex items-center gap-2 text-xs text-muted-foreground">
                          {!n.read ? <span className="size-2 shrink-0 rounded-full bg-primary" aria-hidden /> : null}
                          <span className="font-medium">{NOTICE_LABELS[n.kind]}</span>
                          <span aria-hidden>·</span>
                          <LocalTime iso={n.createdAt} />
                        </span>
                        <span className="truncate font-medium">{n.title}</span>
                        <span className="text-sm break-words">{n.body}</span>
                      </span>
                    </button>
                  </form>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </>
  );
}
