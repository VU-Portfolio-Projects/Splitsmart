import Link from "next/link";
import { DemoSwitcher } from "@/components/DemoSwitcher";
import { SideGroupLink, SideNav, TabBar } from "@/components/Nav";
import { Logo } from "@/components/ui";
import { rupeesShort } from "@/lib/format";
import { service } from "@/server/app-db";
import { requireUser } from "@/server/session";

export default async function AppLayout({ children }: LayoutProps<"/">) {
  const me = await requireUser();
  const groups = await service().listGroups(me.id);

  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[17rem_1fr]">
      <a href="#main" className="sr-only z-50 rounded-lg bg-surface px-4 py-2 font-semibold focus:not-sr-only focus:fixed focus:top-3 focus:left-3">
        Skip to content
      </a>

      <aside className="sticky top-0 hidden h-dvh flex-col gap-6 overflow-y-auto border-r border-line px-4 py-6 lg:flex">
        <Link href="/groups" className="px-3">
          <Logo />
        </Link>
        <SideNav />
        <div className="flex flex-col gap-1">
          <p className="label px-3 pb-1">Your groups</p>
          {groups.map((g) => (
            <SideGroupLink key={g.id} href={`/groups/${g.id}`}>
              <span aria-hidden>{g.emoji}</span>
              <span className="min-w-0 flex-1 truncate">{g.name}</span>
              <span className={`money text-sm font-semibold ${g.myBalancePaise > 0 ? "text-jade" : g.myBalancePaise < 0 ? "text-coral" : "text-ink-faint"}`}>
                {g.myBalancePaise === 0 ? "even" : `${g.myBalancePaise > 0 ? "+" : "−"}${rupeesShort(Math.abs(g.myBalancePaise))}`}
                <span className="sr-only">{g.myBalancePaise > 0 ? " you're owed" : g.myBalancePaise < 0 ? " you owe" : ""}</span>
              </span>
            </SideGroupLink>
          ))}
          <Link href="/groups/new" className="flex min-h-11 items-center gap-3 rounded-xl px-3 text-[0.9375rem] font-semibold text-jade hover:bg-jade-soft">
            <span aria-hidden className="text-lg leading-none">+</span> New group
          </Link>
        </div>
        {me.demo && (
          <div className="mt-auto rounded-2xl border border-marigold/50 bg-marigold-soft p-3">
            <DemoSwitcher me={me} />
          </div>
        )}
      </aside>

      <div className="flex min-w-0 flex-col">
        {me.demo && (
          <div className="border-b border-marigold/40 bg-marigold-soft px-4 py-2 pt-[max(env(safe-area-inset-top),0.5rem)] lg:hidden">
            <DemoSwitcher me={me} compact />
          </div>
        )}
        <main id="main" className="mx-auto w-full max-w-5xl flex-1 px-4 pt-4 pb-32 sm:px-6 lg:px-10 lg:pt-8 lg:pb-16">
          {children}
        </main>
      </div>
      <TabBar />
    </div>
  );
}
