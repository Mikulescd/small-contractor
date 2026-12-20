import { BellIcon, BriefcaseIcon, CalendarIcon, EllipsisIcon, UsersIcon, type LucideIcon } from "lucide-react";

/** `badge`: shows the unread notice count. */
export type NavItem = { href: string; label: string; icon: LucideIcon; badge?: boolean };

export const NAV_ITEMS: NavItem[] = [
  { href: "/jobs", label: "Jobs", icon: BriefcaseIcon },
  { href: "/contacts", label: "Contacts", icon: UsersIcon },
  { href: "/calendar", label: "Calendar", icon: CalendarIcon },
  { href: "/notices", label: "Notices", icon: BellIcon, badge: true },
  { href: "/more", label: "More", icon: EllipsisIcon },
];

export function isActive(pathname: string, href: string) {
  return pathname === href || pathname.startsWith(`${href}/`);
}
