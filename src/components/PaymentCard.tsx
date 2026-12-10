"use client";

import { useActionState, useState } from "react";
import { recordPayment, type FormState } from "@/app/actions";
import { firstName, rupees } from "@/lib/format";
import { SubmitButton } from "./SubmitButton";
import { Avatar, Notice } from "./ui";

interface P {
  id: string;
  name: string;
  upiId: string | null;
}

/**
 * One payment in the settle-up plan. The payer gets a UPI deep link (opens the
 * UPI app on a phone) and, on a big screen, a QR code to scan with the phone.
 * SplitSmart never moves money: either side records it with "I've paid".
 */
export function PaymentCard({ groupId, from, to, amountPaise, upiLink, qrSvg, meId }: { groupId: string; from: P; to: P; amountPaise: number; upiLink: string | null; qrSvg: string | null; meId: string }) {
  const [state, action] = useActionState<FormState, FormData>(recordPayment, {});
  const [key] = useState(() => crypto.randomUUID());
  const [copied, setCopied] = useState(false);
  const mine = from.id === meId;
  const toMe = to.id === meId;

  return (
    <li className="card flex flex-col gap-4 p-5">
      <div className="flex items-center gap-3">
        <Avatar name={from.name} />
        <div className="min-w-0 flex-1">
          <p className="font-semibold">
            {mine ? "You pay" : `${firstName(from.name)} pays`} {toMe ? "you" : firstName(to.name)}
          </p>
          <p className="truncate text-sm text-ink-soft">{to.upiId ? `UPI: ${to.upiId}` : `${firstName(to.name)} hasn't added a UPI ID`}</p>
        </div>
        <p className="figure text-2xl">{rupees(amountPaise)}</p>
      </div>

      {mine && upiLink && (
        <div className="flex flex-col gap-3 md:flex-row md:items-center">
          {qrSvg && (
            <figure className="hidden shrink-0 flex-col items-center gap-1 md:flex">
              <div className="size-36 rounded-xl bg-white p-2" role="img" aria-label={`UPI QR code to pay ${to.name} ${rupees(amountPaise)}`} dangerouslySetInnerHTML={{ __html: qrSvg }} />
              <figcaption className="text-xs text-ink-soft">Scan with any UPI app</figcaption>
            </figure>
          )}
          <div className="flex flex-1 flex-col gap-2">
            <a href={upiLink} className="btn btn-settle md:pointer-fine:hidden">
              Pay {rupees(amountPaise)} with UPI
            </a>
            <button
              type="button"
              className="btn btn-ghost min-h-10 text-[0.9375rem]"
              onClick={async () => {
                await navigator.clipboard?.writeText(to.upiId ?? "").catch(() => {});
                setCopied(true);
              }}
            >
              {copied ? "UPI ID copied" : `Copy ${firstName(to.name)}'s UPI ID`}
            </button>
            <p className="text-sm text-ink-soft md:pointer-fine:hidden">Opens your UPI app with the amount and a note filled in. Come back and tap &quot;I&apos;ve paid&quot; once it goes through.</p>
            <p className="hidden text-sm text-ink-soft md:pointer-fine:block">Scan the code with any UPI app on your phone: the amount and a note are filled in. Come back and tap &quot;I&apos;ve paid&quot; once it goes through.</p>
          </div>
        </div>
      )}

      {(mine || toMe) && !state.ok && (
        <form action={action} className="flex flex-col gap-2">
          <input type="hidden" name="groupId" value={groupId} />
          <input type="hidden" name="from" value={from.id} />
          <input type="hidden" name="to" value={to.id} />
          <input type="hidden" name="amountPaise" value={amountPaise} />
          <input type="hidden" name="method" value={mine && upiLink ? "upi" : "cash"} />
          <input type="hidden" name="idempotencyKey" value={key} />
          <SubmitButton kind="secondary" pendingLabel="Recording…">
            {mine ? "I've paid" : `${firstName(from.name)} paid me`}
          </SubmitButton>
        </form>
      )}
      {!mine && !toMe && (
        <p className="text-sm text-ink-soft">
          Only {firstName(from.name)} or {firstName(to.name)} can record this one.
        </p>
      )}
      {state.error && <Notice tone="error" title="Couldn't record that payment">{state.error}</Notice>}
      {state.ok && <Notice title={state.ok} />}
    </li>
  );
}
