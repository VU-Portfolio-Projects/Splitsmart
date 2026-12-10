import type { Metadata } from "next";
import Link from "next/link";
import { deleteExpense, stopMonthlyBill } from "@/app/actions";
import { AddMemberForm } from "@/components/AddMemberForm";
import { SubmitButton } from "@/components/SubmitButton";
import { Avatar, Balance, BalanceBar, cx, Notice, PageTitle } from "@/components/ui";
import { CATEGORY_ICON, CATEGORY_LABEL, firstName, rupees, rupeesShort, shortDate } from "@/lib/format";
import { loadGroup } from "@/server/load";
import { requireUser } from "@/server/session";

export const metadata: Metadata = { title: "Group" };

const TABS = [
  ["expenses", "Expenses"],
  ["payments", "Payments"],
  ["monthly", "Monthly bills"],
] as const;

export default async function GroupPage({ params, searchParams }: PageProps<"/groups/[id]">) {
  const { id } = await params;
  const sp = await searchParams;
  const me = await requireUser();
  const g = await loadGroup(id, me.id);
  const tab = TABS.find(([k]) => k === sp.tab)?.[0] ?? "expenses";
  const name = (uid: string) => (uid === me.id ? "You" : firstName(g.members.find((m) => m.id === uid)?.name ?? "Someone"));
  const myPayments = g.settlePlan.filter((p) => p.from === me.id);
  const maxBalance = Math.max(1, ...g.members.map((m) => Math.abs(m.balancePaise)));

  const settleLabel = myPayments.length
    ? `Settle up: you pay ${myPayments.length === 1 ? rupees(myPayments[0]!.amountPaise) : `${myPayments.length} people`}`
    : `Settle up in ${g.settlePlan.length} payment${g.settlePlan.length === 1 ? "" : "s"}`;

  return (
    <div className="flex flex-col gap-5">
      <title>{`${g.name} · SplitSmart`}</title>
      <PageTitle
        back={{ href: "/groups", label: "Groups" }}
        eyebrow={`${g.members.length} people · ${rupeesShort(g.totalSpentPaise)} spent in total`}
        title={
          <span className="flex items-center gap-3">
            <span aria-hidden>{g.emoji}</span>
            {g.name}
          </span>
        }
      />
      {sp.added === "1" && <Notice title="Expense added">Balances below are up to date.</Notice>}

      {/* Phone: balance, then history, then people. Wide screen: history on the left, balance and people on the right. */}
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_22rem] lg:grid-rows-[auto_1fr] lg:items-start">
          <section aria-label="Your balance" className="card flex flex-col gap-4 p-5 lg:col-start-2 lg:row-start-1">
            <Balance paise={g.myBalancePaise} size="xl" />
            {g.settlePlan.length > 0 ? (
              <Link href={`/groups/${g.id}/settle`} className="btn btn-settle w-full">
                {settleLabel}
              </Link>
            ) : (
              <Notice title="Everyone's even">Nothing to settle in this group right now.</Notice>
            )}
            <Link href={`/groups/${g.id}/add`} className="btn btn-primary hidden w-full lg:inline-flex">
              <span aria-hidden className="text-xl leading-none">+</span> Add an expense
            </Link>
          </section>

          <section aria-labelledby="people" className="card order-last p-5 lg:order-none lg:col-start-2 lg:row-start-2">
            <h2 id="people" className="mb-3 font-semibold">Who&apos;s up, who&apos;s down</h2>
            <ul className="flex flex-col gap-3">
              {g.members.map((m) => (
                <li key={m.id} className="grid grid-cols-[auto_1fr_auto] items-center gap-x-3 gap-y-1.5">
                  <Avatar name={m.name} size={34} ring={m.balancePaise > 0 ? "owed" : m.balancePaise < 0 ? "owe" : undefined} />
                  <span className="truncate font-medium">{m.id === me.id ? "You" : m.name}</span>
                  <span className={cx("money text-sm font-semibold", m.balancePaise > 0 ? "text-jade" : m.balancePaise < 0 ? "text-coral" : "text-ink-faint")}>
                    {m.balancePaise === 0 ? "even" : `${m.balancePaise > 0 ? "+" : "−"}${rupees(Math.abs(m.balancePaise))}`}
                    <span className="sr-only">{m.balancePaise > 0 ? " is owed" : m.balancePaise < 0 ? " owes" : ""}</span>
                  </span>
                  <span className="col-span-3 pl-[46px]">
                    <BalanceBar paise={m.balancePaise} max={maxBalance} />
                  </span>
                </li>
              ))}
            </ul>
            <details className="group mt-4 border-t border-line pt-3">
              <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 font-semibold text-jade">
                <span aria-hidden className="text-lg leading-none transition-transform group-open:rotate-45">+</span> Add someone
              </summary>
              <div className="pt-2">
                <AddMemberForm groupId={g.id} demo={!!me.demo} />
              </div>
            </details>
          </section>

        <section aria-label="History" className="flex min-w-0 flex-col gap-4 lg:col-start-1 lg:row-span-2 lg:row-start-1">
          <nav aria-label="Group views" className="grid grid-cols-3 gap-1 rounded-xl bg-sunken p-1">
            {TABS.map(([k, label]) => (
              <Link
                key={k}
                href={k === "expenses" ? `/groups/${g.id}` : `/groups/${g.id}?tab=${k}`}
                aria-current={tab === k ? "page" : undefined}
                scroll={false}
                className={cx("flex min-h-10 items-center justify-center rounded-lg px-1 text-center text-[0.9375rem]", tab === k ? "bg-surface font-semibold shadow-card" : "text-ink-soft")}
              >
                {label}
                {k === "monthly" && g.recurring.length > 0 ? ` (${g.recurring.length})` : ""}
              </Link>
            ))}
          </nav>

          {tab === "expenses" && (
            <ul className="card divide-y divide-line overflow-hidden">
              {g.expenses.length === 0 && <li className="p-5 text-ink-soft">No expenses yet. Add the first one and SplitSmart will keep the balances.</li>}
              {g.expenses.map((e) => {
                const mine = e.paidBy === me.id;
                return (
                  <li key={e.id} className="group/row relative">
                    <div className="grid grid-cols-[2.75rem_1fr_auto] items-center gap-3 px-4 py-3">
                      <span className="flex flex-col items-center text-center">
                        <span aria-hidden className="text-xl">{CATEGORY_ICON[e.category] ?? "🧾"}</span>
                        <span className="text-xs text-ink-soft">{shortDate(e.spentOn)}</span>
                      </span>
                      <span className="min-w-0">
                        <span className="line-clamp-2 block font-semibold break-words">{e.description}</span>
                        <span className="block text-sm text-ink-soft">
                          {name(e.paidBy)} paid {rupees(e.amountPaise)}
                          {e.recurring ? " · monthly" : ""}
                          {e.splitType !== "equal" ? ` · by ${e.splitType === "exact" ? "amount" : "shares"}` : ""}
                          <span className="sr-only">, {CATEGORY_LABEL[e.category]}</span>
                        </span>
                      </span>
                      <span className="flex flex-col items-end text-right">
                        {mine ? (
                          <>
                            <span className="text-xs font-semibold text-jade">you lent</span>
                            <span className="money font-semibold text-jade">{rupees(e.amountPaise - e.mySharePaise)}</span>
                          </>
                        ) : e.mySharePaise === 0 ? (
                          <span className="text-xs font-semibold text-ink-faint">not involved</span>
                        ) : (
                          <>
                            <span className="text-xs font-semibold text-coral">your share</span>
                            <span className="money font-semibold text-coral">{rupees(e.mySharePaise)}</span>
                          </>
                        )}
                      </span>
                    </div>
                    <details className="px-4 pb-2 text-sm transition-opacity [&:not([open])]:-mt-2 [@media(hover:hover)]:[&:not([open])]:opacity-0 [@media(hover:hover)]:group-hover/row:opacity-100 [@media(hover:hover)]:focus-within:opacity-100">
                      <summary className="ml-[3.5rem] inline-flex min-h-8 cursor-pointer list-none items-center text-ink-faint hover:text-coral">
                        Remove<span className="sr-only"> {e.description}</span>
                      </summary>
                      <form action={deleteExpense} className="ml-[3.5rem] flex flex-wrap items-center gap-2 py-2">
                        <input type="hidden" name="groupId" value={g.id} />
                        <input type="hidden" name="expenseId" value={e.id} />
                        <span className="text-ink-soft">Remove “{e.description}” for everyone?</span>
                        <SubmitButton kind="danger" className="min-h-9 px-3 text-sm">
                          Remove expense
                        </SubmitButton>
                      </form>
                    </details>
                  </li>
                );
              })}
            </ul>
          )}

          {tab === "payments" && (
            <div className="flex flex-col gap-3">
              <p className="text-ink-soft">Payments already made in this group.</p>
              <ul className="card divide-y divide-line">
                {g.settlements.length === 0 && <li className="p-5 text-ink-soft">No one has settled up yet.</li>}
                {g.settlements.map((s) => (
                  <li key={s.id} className="flex items-center justify-between gap-3 px-4 py-3">
                    <span>
                      <span className="font-medium">
                        {name(s.from)} paid {s.to === me.id ? "you" : name(s.to)}
                      </span>
                      <span className="block text-sm text-ink-soft">
                        {s.method === "upi" ? "UPI" : "Cash"}, {shortDate(s.createdAt)}
                      </span>
                    </span>
                    <span className="money font-semibold">{rupees(s.amountPaise)}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {tab === "monthly" && (
            <div className="flex flex-col gap-3">
              <p className="text-ink-soft">Added automatically on their day each month and split equally. If nobody opens the app for a while, the missed months are added too, once each.</p>
              {g.recurring.length === 0 && <p className="card p-5 text-ink-soft">No monthly bills. Rent, Wi-Fi or a cook&apos;s salary can be set up once and forgotten.</p>}
              <ul className="flex flex-col gap-3">
                {g.recurring.map((b) => (
                  <li key={b.id} className="card flex flex-wrap items-center justify-between gap-3 p-4">
                    <span className="min-w-0">
                      <span className="block font-semibold">{b.description}</span>
                      <span className="block text-sm text-ink-soft">
                        {CATEGORY_LABEL[b.category] ?? b.category}, paid by {name(b.paidBy)}, split {b.splitWith} ways. Next on {shortDate(b.nextDue)}.
                      </span>
                    </span>
                    <span className="flex items-center gap-3">
                      <span className="money font-semibold">{rupees(b.amountPaise)}</span>
                      <form action={stopMonthlyBill}>
                        <input type="hidden" name="groupId" value={g.id} />
                        <input type="hidden" name="billId" value={b.id} />
                        <SubmitButton kind="danger" className="min-h-10 px-3 text-sm">
                          Stop<span className="sr-only"> {b.description}</span>
                        </SubmitButton>
                      </form>
                    </span>
                  </li>
                ))}
              </ul>
              <Link href={`/groups/${g.id}/bills/new`} className="btn btn-secondary">
                Add a monthly bill
              </Link>
            </div>
          )}
        </section>
      </div>

      <div aria-hidden className="h-16 lg:hidden" />
      {/* On a phone the main action sits above the tab bar, never on top of the list. */}
      <div className="fixed inset-x-0 bottom-[calc(4rem+env(safe-area-inset-bottom))] z-20 border-t border-line bg-bg/95 px-4 py-3 backdrop-blur lg:hidden">
        <Link href={`/groups/${g.id}/add`} className="btn btn-primary mx-auto flex w-full max-w-xl">
          <span aria-hidden className="text-xl leading-none">+</span> Add an expense
        </Link>
      </div>
    </div>
  );
}
