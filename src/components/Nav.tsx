"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { cx } from "./ui";

const icons: Record<string, ReactNode> = {
  groups: (
    <svg aria-hidden width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
      <circle cx="9" cy="8" r="3.5" />
      <path d="M2.5 20c.8-3.6 3.3-5.5 6.5-5.5s5.7 1.9 6.5 5.5" />
      <circle cx="17" cy="9" r="2.5" />
      <path d="M17.5 14.5c2.2.3 3.6 2 4 4.5" />
    </svg>
  ),
  month: (
    <svg aria-hidden width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <rect x="3" y="12" width="4" height="8" rx="1" />
      <rect x="10" y="7" width="4" height="13" rx="1" />
      <rect x="17" y="3" width="4" height="17" rx="1" />
    </svg>
  ),
  you: (
    <svg aria-hidden width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
      <circle cx="12" cy="8" r="4" />
      <path d="M4 21c1-4.2 4-6.5 8-6.5s7 2.3 8 6.5" />
    </svg>
  ),
};

const items = [
  { href: "/groups", label: "Groups", icon: "groups" },
  { href: "/month", label: "This month", icon: "month" },
  { href: "/you", label: "You", icon: "you" },
];

const isActive = (path: string, href: string) => path === href || path.startsWith(`${href}/`);

/** Bottom tab bar on phones. */
export function TabBar() {
  const path = usePathname();
  return (
    <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden">
      <ul className="mx-auto grid max-w-md grid-cols-3">
        {items.map((it) => {
          const on = isActive(path, it.href);
          return (
            <li key={it.href}>
              <Link href={it.href} aria-current={on ? "page" : undefined} className={cx("flex min-h-16 flex-col items-center justify-center gap-0.5 text-xs font-semibold", on ? "text-jade" : "text-ink-faint")}>
                {icons[it.icon]}
                {it.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

/** Sidebar links on wide screens. */
export function SideNav() {
  const path = usePathname();
  return (
    <nav aria-label="Main">
      <ul className="flex flex-col gap-1">
        {items.map((it) => {
          const on = isActive(path, it.href);
          return (
            <li key={it.href}>
              <Link href={it.href} aria-current={on ? "page" : undefined} className={cx("flex min-h-11 items-center gap-3 rounded-xl px-3 font-semibold", on ? "bg-jade-soft text-jade-deep" : "text-ink-soft hover:bg-sunken")}>
                {icons[it.icon]}
                {it.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

export function SideGroupLink({ href, children }: { href: string; children: ReactNode }) {
  const path = usePathname();
  const on = isActive(path, href);
  return (
    <Link href={href} aria-current={on ? "page" : undefined} className={cx("flex min-h-11 items-center gap-3 rounded-xl px-3 text-[0.9375rem]", on ? "bg-surface shadow-card" : "hover:bg-sunken")}>
      {children}
    </Link>
  );
}
