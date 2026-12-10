import type { Metadata } from "next";
import Link from "next/link";
import { Balance, Empty, PageTitle } from "@/components/ui";
import { firstName, rupees, shortDate } from "@/lib/format";
import { service } from "@/server/app-db";
import { requireUser } from "@/server/session";

export const metadata: Metadata = { title: "Your groups" };

export default async function GroupsPage() {
  const me = await requireUser();
  const groups = await service().listGroups(me.id);
  const owed = groups.reduce((a, g) => a + Math.max(g.myBalancePaise, 0), 0);
  const owe = groups.reduce((a, g) => a + Math.max(-g.myBalancePaise, 0), 0);

  return (
    <div className="flex flex-col gap-6">
      <PageTitle eyebrow={`Hi ${firstName(me.name)}`} title="Your groups">
        <Link href="/groups/new" className="btn btn-secondary hidden min-h-11 sm:inline-flex">
          New group
        </Link>
      </PageTitle>

      <section aria-label="Totals across your groups" className="grid grid-cols-2 gap-3">
        <div className="rounded-[var(--radius-card)] bg-jade p-4 text-on-jade sm:p-5">
          <p className="text-sm font-semibold opacity-85">You&apos;re owed</p>
          <p className="figure mt-1 text-3xl sm:text-4xl">{rupees(owed).replace(/\.\d\d$/, "")}</p>
          <p className="sr-only">{rupees(owed)} in total</p>
        </div>
        <div className="card p-4 sm:p-5">
          <p className="text-sm font-semibold text-ink-soft">You owe</p>
          <p className={`figure mt-1 text-3xl sm:text-4xl ${owe > 0 ? "text-coral" : ""}`}>{rupees(owe).replace(/\.\d\d$/, "")}</p>
          <p className="sr-only">{rupees(owe)} in total</p>
        </div>
      </section>

      {groups.length === 0 ? (
        <Empty title="No groups yet">Start one for your flat, a trip, or office lunches, then add the people you share costs with.</Empty>
      ) : (
        <ul className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {groups.map((g, i) => (
            <li key={g.id} className="rise min-w-0" style={{ animationDelay: `${i * 40}ms` }}>
              <Link href={`/groups/${g.id}`} className="card flex items-center gap-3 p-4 transition-transform hover:-translate-y-0.5">
                <span aria-hidden className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-sunken text-2xl">
                  {g.emoji}
                </span>
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate font-semibold">{g.name}</span>
                  <span className="text-sm text-ink-soft">
                    {g.memberCount} people{g.lastActivity ? `, last expense ${shortDate(g.lastActivity)}` : ""}
                  </span>
                </span>
                <Balance paise={g.myBalancePaise} align="right" />
              </Link>
            </li>
          ))}
        </ul>
      )}
      <Link href="/groups/new" className="btn btn-secondary sm:hidden">
        Start a new group
      </Link>
    </div>
  );
}
