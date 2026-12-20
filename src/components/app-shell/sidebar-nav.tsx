"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense } from "react";

import { cn } from "@/lib/utils";

import { NAV_ITEMS, isActive } from "./nav-items";
import { UnreadBadge } from "./unread-badge";

export function SidebarNav() {
  // Reading the URL must happen inside Suspense (Cache Components). The fallback is the
  // same nav with nothing highlighted, so it never flickers or shifts.
  return (
    <Suspense fallback={<SidebarNavView pathname="" />}>
      <SidebarNavWithPath />
    </Suspense>
  );
}

function SidebarNavWithPath() {
  return <SidebarNavView pathname={usePathname()} />;
}

function SidebarNavView({ pathname }: { pathname: string }) {
  return (
    <nav aria-label="Main" data-testid="sidebar-nav" className="px-2">
      <ul className="grid gap-1">
        {NAV_ITEMS.map(({ href, label, icon: Icon, badge }) => {
          const active = isActive(pathname, href);
          return (
            <li key={href}>
              <Link
                href={href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex h-10 items-center gap-3 rounded-lg px-3 text-sm font-medium",
                  active
                    ? "bg-sidebar-accent text-sidebar-accent-foreground"
                    : "text-muted-foreground hover:bg-sidebar-accent/60 hover:text-foreground",
                )}
              >
                <Icon className="size-5" aria-hidden />
                {label}
                {badge ? (
                  <span className="ml-auto">
                    <UnreadBadge pathname={pathname} />
                  </span>
                ) : null}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
