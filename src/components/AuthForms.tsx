"use client";

import { useActionState } from "react";
import { createAccount, signIn, type FormState } from "@/app/actions";
import { SubmitButton } from "./SubmitButton";
import { Notice } from "./ui";

export function SignInForm() {
  const [state, action] = useActionState<FormState, FormData>(signIn, {});
  return (
    <form action={action} className="flex flex-col gap-3" noValidate>
      <label className="flex flex-col gap-1.5">
        <span className="label">Email</span>
        <input className="field" name="email" type="email" autoComplete="email" inputMode="email" autoCapitalize="none" defaultValue={state.fields?.email} required aria-invalid={!!state.error} />
      </label>
      <label className="flex flex-col gap-1.5">
        <span className="label">Password</span>
        <input className="field" name="password" type="password" autoComplete="current-password" required aria-invalid={!!state.error} />
      </label>
      {state.error && <Notice tone="error" title={state.error} />}
      <SubmitButton kind="secondary" pendingLabel="Signing in…">
        Sign in
      </SubmitButton>
    </form>
  );
}

export function RegisterForm() {
  const [state, action] = useActionState<FormState, FormData>(createAccount, {});
  return (
    <form action={action} className="flex flex-col gap-3" noValidate>
      <label className="flex flex-col gap-1.5">
        <span className="label">Your name</span>
        <input className="field" name="name" autoComplete="name" defaultValue={state.fields?.name} required />
      </label>
      <label className="flex flex-col gap-1.5">
        <span className="label">Email</span>
        <input className="field" name="email" type="email" autoComplete="email" inputMode="email" autoCapitalize="none" defaultValue={state.fields?.email} required />
      </label>
      <label className="flex flex-col gap-1.5">
        <span className="label">Password</span>
        <input className="field" name="password" type="password" autoComplete="new-password" minLength={8} required aria-describedby="pw-hint" />
        <span id="pw-hint" className="text-sm text-ink-soft">
          At least 8 characters.
        </span>
      </label>
      {state.error && <Notice tone="error" title={state.error} />}
      <SubmitButton kind="secondary" pendingLabel="Creating your account…">
        Create account
      </SubmitButton>
    </form>
  );
}
