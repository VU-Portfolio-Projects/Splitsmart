"use client";

import { useActionState } from "react";
import { addMember, type FormState } from "@/app/actions";
import { SubmitButton } from "./SubmitButton";
import { Notice } from "./ui";

export function AddMemberForm({ groupId, demo }: { groupId: string; demo: boolean }) {
  const [state, action] = useActionState<FormState, FormData>(addMember, {});
  return (
    <form action={action} className="flex flex-col gap-2" noValidate>
      <input type="hidden" name="groupId" value={groupId} />
      <label className="flex flex-col gap-1.5">
        <span className="label">Their email</span>
        <input key={state.ok} className="field" name="email" type="email" inputMode="email" autoCapitalize="none" placeholder={demo ? "meera@splitsmart.app" : "friend@example.com"} defaultValue={state.ok ? "" : state.fields?.email} required />
      </label>
      {state.error && <Notice tone="error" title={state.error} />}
      {state.ok && <Notice title={state.ok} />}
      <SubmitButton kind="secondary" pendingLabel="Adding…">
        Add to group
      </SubmitButton>
    </form>
  );
}
