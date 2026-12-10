"use client";

import { useActionState } from "react";
import { addMonthlyBill, type FormState } from "@/app/actions";
import { CATEGORY_ICON, CATEGORY_LABEL, firstName } from "@/lib/format";
import { SubmitButton } from "./SubmitButton";
import { Notice } from "./ui";

export function BillForm({ groupId, members, meId }: { groupId: string; members: Array<{ id: string; name: string }>; meId: string }) {
  const [state, action] = useActionState<FormState, FormData>(addMonthlyBill, {});
  const f = state.fields ?? {};
  return (
    <form action={action} className="flex flex-col gap-6" noValidate>
      <input type="hidden" name="groupId" value={groupId} />
      <div className="card flex flex-col gap-4 p-5">
        <label className="flex flex-col gap-1.5">
          <span className="label">Bill</span>
          <input className="field" name="description" placeholder="Airtel Wi-Fi" maxLength={80} defaultValue={f.description} required autoFocus />
        </label>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="flex flex-col gap-1.5">
            <span className="label">Amount each month (₹)</span>
            <input className="field money" name="amount" inputMode="decimal" placeholder="1,178.82" defaultValue={f.amount} required />
          </label>
          <label className="flex flex-col gap-1.5">
            <span className="label">Day of the month</span>
            <select className="field" name="dayOfMonth" defaultValue={f.dayOfMonth ?? "1"} aria-describedby="day-hint">
              {Array.from({ length: 28 }, (_, i) => (
                <option key={i + 1} value={i + 1}>
                  {i + 1}
                </option>
              ))}
            </select>
            <span id="day-hint" className="text-sm text-ink-soft">
              1 to 28, so it happens every month.
            </span>
          </label>
        </div>
      </div>
      <fieldset className="flex flex-col gap-2">
        <legend className="label mb-2">Category</legend>
        <div className="flex flex-wrap gap-2">
          {Object.entries(CATEGORY_LABEL).map(([k, label]) => (
            <label key={k} className="chip">
              <input type="radio" name="category" value={k} defaultChecked={(f.category ?? "utilities") === k} className="sr-only" />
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
      <fieldset className="flex flex-col gap-2">
        <legend className="label mb-2">Split equally between</legend>
        <div className="flex flex-wrap gap-2">
          {members.map((m) => (
            <label key={m.id} className="chip">
              <input type="checkbox" name="include" value={m.id} defaultChecked className="sr-only" />
              {m.id === meId ? "You" : firstName(m.name)}
            </label>
          ))}
        </div>
      </fieldset>
      {state.error && <Notice tone="error" title="Not saved">{state.error}</Notice>}
      <SubmitButton pendingLabel="Saving…">Add monthly bill</SubmitButton>
    </form>
  );
}
