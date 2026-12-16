import { BriefcaseIcon, CalendarIcon, EllipsisIcon, UsersIcon, type LucideIcon } from "lucide-react";

export type NavItem = { href: string; label: string; icon: LucideIcon };

export const NAV_ITEMS: NavItem[] = [
  { href: "/jobs", label: "Jobs", icon: BriefcaseIcon },
  { href: "/contacts", label: "Contacts", icon: UsersIcon },
  { href: "/calendar", label: "Calendar", icon: CalendarIcon },
  { href: "/more", label: "More", icon: EllipsisIcon },
];

export function isActive(pathname: string, href: string) {
  return pathname === href || pathname.startsWith(`${href}/`);
}
