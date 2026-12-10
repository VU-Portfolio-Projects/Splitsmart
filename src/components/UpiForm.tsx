"use client";

import { useActionState } from "react";
import { saveUpi, type FormState } from "@/app/actions";
import { SubmitButton } from "./SubmitButton";
import { Notice } from "./ui";

export function UpiForm({ upiId }: { upiId: string | null }) {
  const [state, action] = useActionState<FormState, FormData>(saveUpi, {});
  return (
    <form action={action} className="flex flex-col gap-3" noValidate>
      <label className="flex flex-col gap-1.5">
        <span className="label">Your UPI ID</span>
        <input className="field" name="upiId" placeholder="yourname@okbank" autoCapitalize="none" autoCorrect="off" spellCheck={false} defaultValue={state.fields?.upiId ?? upiId ?? ""} aria-invalid={!!state.error} />
      </label>
      {state.error && <Notice tone="error" title={state.error} />}
      {state.ok && <Notice title={state.ok} />}
      <SubmitButton pendingLabel="Saving…">Save UPI ID</SubmitButton>
    </form>
  );
}
