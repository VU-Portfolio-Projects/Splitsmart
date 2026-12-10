import type { Metadata } from "next";
import Link from "next/link";
import { PageTitle } from "@/components/ui";
import { CATEGORY_ICON, CATEGORY_LABEL, monthName, rupees, shiftMonth } from "@/lib/format";
import { service } from "@/server/app-db";
import { requireUser } from "@/server/session";

export const metadata: Metadata = { title: "This month" };

export default async function MonthPage({ searchParams }: PageProps<"/month">) {
  const me = await requireUser();
  const svc = service();
  const current = svc.currentMonth();
  const m = (await searchParams).m;
  const month = typeof m === "string" && /^\d{4}-\d{2}$/.test(m) && m <= current ? m : current;
  const s = await svc.summary(me.id, month);

  const [y, mo] = month.split("-").map(Number) as [number, number];
  const days = new Date(Date.UTC(y, mo, 0)).getUTCDate();
  const byDay = new Map(s.daily.map((d) => [Number(d.date.slice(8, 10)), d.amountPaise]));
  const max = Math.max(1, ...s.daily.map((d) => d.amountPaise));
  const W = 310;
  const H = 72;
  const bw = W / days;

  const change =
    s.changeRatio == null
      ? "Nothing to compare with last month."
      : Math.abs(s.changeRatio) < 0.05
        ? "About the same as last month."
        : `${Math.round(Math.abs(s.changeRatio) * 100)}% ${s.changeRatio > 0 ? "more" : "less"} than last month (${rupees(s.previousMonthSharePaise)}).`;

  return (
    <div className="flex flex-col gap-5">
      <PageTitle eyebrow="Your share of spending across all groups" title={monthName(month)}>
        <nav aria-label="Month" className="flex gap-2">
          <Link href={`/month?m=${shiftMonth(month, -1)}`} className="btn btn-secondary size-11 min-h-11 rounded-full p-0" aria-label="Previous month">
            <svg aria-hidden width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <path d="M15 5l-7 7 7 7" />
            </svg>
          </Link>
          {month < current ? (
            <Link href={`/month?m=${shiftMonth(month, 1)}`} className="btn btn-secondary size-11 min-h-11 rounded-full p-0" aria-label="Next month">
              <svg aria-hidden width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                <path d="M9 5l7 7-7 7" />
              </svg>
            </Link>
          ) : (
            <span aria-hidden className="btn btn-secondary size-11 min-h-11 rounded-full p-0 opacity-35">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                <path d="M9 5l7 7-7 7" />
              </svg>
            </span>
          )}
        </nav>
      </PageTitle>

      <div className="grid gap-5 lg:grid-cols-2 lg:items-start">
        <section className="card flex flex-col gap-2 p-5" aria-label="Your share">
          <p className="label">Your share</p>
          <p className="figure text-5xl">{rupees(s.yourSharePaise)}</p>
          <p className="text-ink-soft">{change}</p>
          <p className="text-ink-soft">You paid {rupees(s.youPaidPaise)} upfront for your groups this month.</p>
          <figure className="mt-3">
            <svg role="img" aria-label={`Daily spending: ${s.daily.length} days with expenses`} viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="h-20 w-full">
              {Array.from({ length: days }, (_, i) => {
                const v = byDay.get(i + 1) ?? 0;
                const h = v ? Math.max(4, (Math.sqrt(v) / Math.sqrt(max)) * (H - 2)) : 2;
                return <rect key={i} x={i * bw + bw * 0.18} y={H - h} width={bw * 0.64} height={h} rx={1.5} className={v ? "fill-jade" : "fill-line"} />;
              })}
            </svg>
            <figcaption className="flex justify-between text-xs text-ink-soft">
              <span>1</span>
              <span>by day</span>
              <span>{days}</span>
            </figcaption>
          </figure>
        </section>

        <section className="card flex flex-col gap-4 p-5" aria-labelledby="by-cat">
          <h2 id="by-cat" className="font-semibold">
            By category
          </h2>
          {s.byCategory.length === 0 && <p className="text-ink-soft">No spending recorded this month.</p>}
          <ul className="flex flex-col gap-4">
            {s.byCategory.map((c) => (
              <li key={c.category} className="flex flex-col gap-1.5">
                <span className="flex justify-between gap-3">
                  <span>
                    <span aria-hidden>{CATEGORY_ICON[c.category]} </span>
                    {CATEGORY_LABEL[c.category] ?? c.category}
                    <span className="text-ink-soft"> · {Math.round(c.share * 100)}%</span>
                  </span>
                  <span className="money font-semibold">{rupees(c.amountPaise)}</span>
                </span>
                <span aria-hidden className="block h-2 overflow-hidden rounded-full bg-sunken">
                  <span className="block h-2 rounded-full bg-jade" style={{ width: `${Math.max(2, c.share * 100)}%` }} />
                </span>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}
