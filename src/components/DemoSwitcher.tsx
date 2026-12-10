"use client";

import { usePathname } from "next/navigation";
import { switchPerson } from "@/app/actions";
import type { SessionUser } from "@/server/accounts";
import { SubmitButton } from "./SubmitButton";

/** In a demo copy, become another of its people, to see the other side of a payment. */
export function DemoSwitcher({ me, compact }: { me: SessionUser; compact?: boolean }) {
  const path = usePathname();
  if (!me.demo) return null;
  const expires = new Date(me.demo.expiresAt);
  const hours = Math.max(1, Math.round((expires.getTime() - Date.now()) / 3_600_000));
  return (
    <form action={switchPerson} className={compact ? "flex items-center gap-2" : "flex flex-col gap-2"}>
      <input type="hidden" name="back" value={path} />
      {!compact && (
        <p className="text-sm text-ink-soft">
          Your private demo copy. It&apos;s deleted in about {hours} hours.
        </p>
      )}
      <label className={compact ? "flex min-w-0 flex-1 items-center gap-2" : "flex flex-col gap-1"}>
        <span className={compact ? "shrink-0 text-sm font-semibold" : "label"}>{compact ? "Demo: you are" : "You are"}</span>
        <select name="userId" defaultValue={me.id} className="field min-h-10 min-w-0 flex-1 py-1 text-[0.9375rem]" aria-describedby={compact ? undefined : undefined}>
          {me.demo.people.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
      </label>
      <SubmitButton kind="secondary" className="min-h-10 px-3 text-[0.9375rem]">
        Switch
      </SubmitButton>
    </form>
  );
}
