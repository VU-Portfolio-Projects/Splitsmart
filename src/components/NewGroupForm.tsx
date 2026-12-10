"use client";

import { useActionState } from "react";
import { createGroup, type FormState } from "@/app/actions";
import { SubmitButton } from "./SubmitButton";
import { Notice } from "./ui";

const EMOJI = ["🏠", "🏖️", "🍱", "🎉", "🚗", "🏔️", "🎓", "👥"];

export function NewGroupForm({ demo }: { demo: boolean }) {
  const [state, action] = useActionState<FormState, FormData>(createGroup, {});
  const emoji = state.fields?.emoji ?? "🏠";
  return (
    <form action={action} className="card flex flex-col gap-5 p-5 sm:p-6" noValidate>
      <label className="flex flex-col gap-1.5">
        <span className="label">Group name</span>
        <input className="field" name="name" placeholder="Flat 302" maxLength={40} defaultValue={state.fields?.name} required autoFocus />
      </label>
      <fieldset className="flex flex-col gap-2">
        <legend className="label mb-2">Icon</legend>
        <div className="flex flex-wrap gap-2">
          {EMOJI.map((e) => (
            <label key={e} className="chip size-12 justify-center p-0 text-2xl">
              <input type="radio" name="emoji" value={e} defaultChecked={e === emoji} className="sr-only" aria-label={`Icon ${e}`} />
              <span aria-hidden>{e}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <label className="flex flex-col gap-1.5">
        <span className="label">Add people by email</span>
        <textarea className="field min-h-24 py-3" name="emails" rows={3} autoCapitalize="none" placeholder="rohan@splitsmart.app, priya@splitsmart.app" defaultValue={state.fields?.emails} aria-describedby="emails-hint" />
        <span id="emails-hint" className="text-sm text-ink-soft">
          {demo ? "In the demo, use the demo people's emails, like rohan@splitsmart.app." : "They need a SplitSmart account. You can add more people later."}
        </span>
      </label>
      {state.error && <Notice tone="error" title={state.error} />}
      <SubmitButton pendingLabel="Creating…">Create group</SubmitButton>
    </form>
  );
}
