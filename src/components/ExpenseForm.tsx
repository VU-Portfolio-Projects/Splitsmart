"use client";

import { useActionState, useMemo, useState } from "react";
import { addExpense, type FormState } from "@/app/actions";
import { splitByWeights, splitEqually } from "@/lib/domain/money";
import { avatarColor, CATEGORY_ICON, CATEGORY_LABEL, firstName, parseRupees, rupees } from "@/lib/format";
import { SubmitButton } from "./SubmitButton";
import { Avatar, cx, Notice } from "./ui";

type SplitType = "equal" | "exact" | "shares";
interface Person {
  id: string;
  name: string;
}

/**
 * Add an expense. The split is previewed as you type with the same paisa-exact
 * functions the server saves with, so what you see is exactly what gets saved.
 */
export function ExpenseForm({ groupId, members, meId, today }: { groupId: string; members: Person[]; meId: string; today: string }) {
  const [state, action] = useActionState<FormState, FormData>(addExpense, {});
  // One key per form, so a retry after a dropped connection can't add the expense twice.
  const [attempt] = useState(() => crypto.randomUUID());
  const [amountText, setAmountText] = useState("");
  const [splitType, setSplitType] = useState<SplitType>("equal");
  const [included, setIncluded] = useState(() => new Set(members.map((m) => m.id)));
  const [exact, setExact] = useState<Record<string, string>>({});
  const [shares, setShares] = useState<Record<string, number>>(() => Object.fromEntries(members.map((m) => [m.id, 1])));

  const amount = parseRupees(amountText);
  const exactTotal = members.reduce((a, m) => a + (parseRupees(exact[m.id] ?? "") ?? 0), 0);

  const preview = useMemo((): Record<string, number> | null => {
    if (!amount) return null;
    try {
      if (splitType === "equal") {
        const ids = members.filter((m) => included.has(m.id)).map((m) => m.id);
        if (!ids.length) return null;
        const a = splitEqually(amount, ids.length);
        return Object.fromEntries(ids.map((id, i) => [id, a[i]!]));
      }
      if (splitType === "shares") {
        const w = members.map((m) => shares[m.id] ?? 0);
        if (w.every((x) => x === 0)) return null;
        const a = splitByWeights(amount, w);
        return Object.fromEntries(members.map((m, i) => [m.id, a[i]!]));
      }
      return Object.fromEntries(members.map((m) => [m.id, parseRupees(exact[m.id] ?? "") ?? 0]));
    } catch {
      return null;
    }
  }, [amount, splitType, members, included, shares, exact]);

  const uneven = splitType === "equal" && preview && new Set(Object.values(preview)).size > 1;
  const f = state.fields ?? {};

  return (
    <form action={action} className="flex flex-col gap-6" noValidate>
      <input type="hidden" name="groupId" value={groupId} />
      <input type="hidden" name="idempotencyKey" value={attempt} />
      <input type="hidden" name="splitType" value={splitType} />
      {members.map((m) => (
        <input key={m.id} type="hidden" name="member" value={m.id} />
      ))}

      <div className="card flex flex-col gap-4 p-5">
        <label className="flex flex-col gap-1.5">
          <span className="label">What was it for?</span>
          <input className="field" name="description" placeholder="Dinner at Toit" maxLength={80} defaultValue={f.description} autoFocus required />
        </label>
        <label className="flex flex-col gap-1.5">
          <span className="label">Amount</span>
          <span className="relative">
            <span aria-hidden className="figure pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-3xl text-ink-faint">
              ₹
            </span>
            <input
              className="field figure min-h-16 pl-11 text-3xl"
              name="amount"
              inputMode="decimal"
              placeholder="0.00"
              autoComplete="off"
              value={amountText}
              onChange={(e) => setAmountText(e.target.value)}
              aria-invalid={amountText !== "" && !amount}
              aria-describedby="amount-hint"
              required
            />
          </span>
          <span id="amount-hint" className={cx("text-sm", amountText !== "" && !amount ? "text-coral" : "text-ink-soft")}>
            {amountText !== "" && !amount ? "Use a number like 1,250 or 899.50." : "Rupees and paise, like 899.50."}
          </span>
        </label>
        <label className="flex flex-col gap-1.5 sm:max-w-56">
          <span className="label">Date</span>
          <input className="field" type="date" name="spentOn" defaultValue={f.spentOn ?? today} max={today} required />
        </label>
      </div>

      <fieldset className="flex flex-col gap-2">
        <legend className="label mb-2">Category</legend>
        <div className="flex flex-wrap gap-2">
          {Object.entries(CATEGORY_LABEL).map(([k, label]) => (
            <label key={k} className="chip">
              <input type="radio" name="category" value={k} defaultChecked={(f.category ?? "food") === k} className="sr-only" />
              <span aria-hidden>{CATEGORY_ICON[k]}</span>
              {label}
            </label>
          ))}
        </div>
      </fieldset>

      <fieldset className="flex flex-col gap-2">
        <legend className="label mb-2">Paid by</legend>
        <div className="flex flex-wrap gap-2">
          {members.map((m) => (
            <label key={m.id} className="chip">
              <input type="radio" name="paidBy" value={m.id} defaultChecked={(f.paidBy ?? meId) === m.id} className="sr-only" />
              {m.id === meId ? "You" : firstName(m.name)}
            </label>
          ))}
        </div>
      </fieldset>

      <fieldset className="flex flex-col gap-3">
        <legend className="label mb-2">Split</legend>
        <div className="grid grid-cols-3 gap-1 rounded-xl bg-sunken p-1">
          {(
            [
              ["equal", "Equally"],
              ["exact", "By amount"],
              ["shares", "By shares"],
            ] as const
          ).map(([k, label]) => (
            <label key={k} className={cx("flex min-h-10 cursor-pointer items-center justify-center rounded-lg text-[0.9375rem] has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-[var(--focus)]", splitType === k ? "bg-surface font-semibold shadow-card" : "text-ink-soft")}>
              <input type="radio" name="splitTypeChoice" value={k} checked={splitType === k} onChange={() => setSplitType(k)} className="sr-only" />
              {label}
            </label>
          ))}
        </div>

        {/* The split bar: each person's slice of the total, to the paisa. */}
        <div aria-hidden className="flex h-3 overflow-hidden rounded-full bg-sunken">
          {preview &&
            members.map((m) =>
              preview[m.id] ? <span key={m.id} className="h-full border-r-2 border-surface transition-[flex-grow] duration-300 last:border-r-0" style={{ flexGrow: preview[m.id], background: avatarColor(m.name) }} /> : null,
            )}
        </div>

        <ul className="card divide-y divide-line">
          {members.map((m) => {
            const share = preview?.[m.id];
            const label = m.id === meId ? "You" : m.name;
            return (
              <li key={m.id} className="flex min-h-16 items-center gap-3 px-4 py-2">
                <Avatar name={m.name} size={32} />
                <span className="min-w-0 flex-1 truncate">{label}</span>
                {splitType === "equal" && (
                  <label className="flex cursor-pointer items-center gap-3">
                    <span className={cx("money min-w-24 text-right font-semibold", included.has(m.id) ? "" : "text-ink-faint")}>{included.has(m.id) ? (share != null ? rupees(share) : "—") : "not in"}</span>
                    <input
                      type="checkbox"
                      name="include"
                      value={m.id}
                      checked={included.has(m.id)}
                      onChange={() => {
                        const next = new Set(included);
                        if (next.has(m.id)) next.delete(m.id);
                        else next.add(m.id);
                        setIncluded(next);
                      }}
                      className="size-6 accent-[var(--jade)]"
                      aria-label={`Include ${label}`}
                    />
                  </label>
                )}
                {splitType === "exact" && (
                  <input
                    className="field money min-h-11 w-32 text-right"
                    name={`exact:${m.id}`}
                    inputMode="decimal"
                    placeholder="0"
                    value={exact[m.id] ?? ""}
                    onChange={(e) => setExact({ ...exact, [m.id]: e.target.value })}
                    aria-label={`${label}: amount`}
                  />
                )}
                {splitType === "shares" && (
                  <span className="flex items-center gap-2">
                    <button type="button" className="btn btn-secondary size-10 min-h-10 rounded-full p-0" aria-label={`Fewer shares for ${label}`} onClick={() => setShares({ ...shares, [m.id]: Math.max(0, (shares[m.id] ?? 0) - 1) })}>
                      −
                    </button>
                    <input type="hidden" name={`shares:${m.id}`} value={shares[m.id] ?? 0} />
                    <output className="w-6 text-center font-semibold" aria-label={`${label}: ${shares[m.id] ?? 0} shares`}>
                      {shares[m.id] ?? 0}
                    </output>
                    <button type="button" className="btn btn-secondary size-10 min-h-10 rounded-full p-0" aria-label={`More shares for ${label}`} onClick={() => setShares({ ...shares, [m.id]: Math.min(20, (shares[m.id] ?? 0) + 1) })}>
                      +
                    </button>
                    <span className="money hidden min-w-24 text-right text-sm text-ink-soft sm:inline">{share != null ? rupees(share) : "—"}</span>
                  </span>
                )}
              </li>
            );
          })}
        </ul>
        <p aria-live="polite" className={cx("text-[0.9375rem]", splitType === "exact" && amount && exactTotal !== amount ? "text-coral" : "text-ink-soft")}>
          {splitType === "exact" && amount
            ? exactTotal === amount
              ? "Adds up exactly."
              : exactTotal < amount
                ? `${rupees(amount - exactTotal)} left to assign.`
                : `${rupees(exactTotal - amount)} more than the total.`
            : uneven
              ? "It doesn't divide evenly, so the extra paise go to the first people listed. Every share adds up to the exact total."
              : splitType === "shares" && amount && preview
                ? "Shares are rounded to the paisa and always add up to the total."
                : ""}
        </p>
      </fieldset>

      {state.error && <Notice tone="error" title="Not saved">{state.error}</Notice>}
      <div className="sticky bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-10 -mx-1 rounded-2xl bg-bg/90 p-1 backdrop-blur lg:bottom-4">
        <SubmitButton className="w-full" pendingLabel="Saving…">
          {amount ? `Save ${rupees(amount)} expense` : "Save expense"}
        </SubmitButton>
      </div>
    </form>
  );
}
