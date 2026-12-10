import Link from "next/link";
import type { ReactNode } from "react";
import { avatarColor, balanceWords, initials, rupees } from "@/lib/format";

export function cx(...c: Array<string | false | null | undefined>) {
  return c.filter(Boolean).join(" ");
}

export function Logo({ className }: { className?: string }) {
  return (
    <span className={cx("inline-flex items-center gap-2", className)}>
      <span aria-hidden className="flex gap-[3px]">
        <span className="h-6 w-3 rounded-l-full bg-jade" />
        <span className="h-6 w-3 rounded-r-full bg-marigold" />
      </span>
      <span className="text-lg font-bold tracking-tight">SplitSmart</span>
    </span>
  );
}

export function Avatar({ name, size = 36, ring }: { name: string; size?: number; ring?: "owed" | "owe" }) {
  return (
    <span
      aria-hidden
      className={cx("inline-flex shrink-0 items-center justify-center rounded-full font-bold text-white", ring === "owed" && "ring-[3px] ring-jade-soft", ring === "owe" && "ring-[3px] ring-coral-soft")}
      style={{ width: size, height: size, background: avatarColor(name), fontSize: size * 0.38 }}
    >
      {initials(name)}
    </span>
  );
}

const toneText = { owed: "text-jade", owe: "text-coral", even: "text-ink-soft" } as const;

/** A balance with its meaning in words: "you're owed ₹1,240.00". */
export function Balance({ paise, size = "md", align = "left" }: { paise: number; size?: "md" | "lg" | "xl"; align?: "left" | "right" }) {
  const w = balanceWords(paise);
  return (
    <div className={cx("flex flex-col", align === "right" ? "items-end text-right" : "items-start")}>
      <span className={cx("text-[0.8125rem] font-semibold", toneText[w.tone])}>{w.label}</span>
      {w.tone !== "even" && (
        <span className={cx(toneText[w.tone], size === "md" ? "money text-base font-semibold" : size === "lg" ? "figure text-4xl" : "figure text-5xl sm:text-6xl")}>{rupees(Math.abs(paise))}</span>
      )}
    </div>
  );
}

export function Notice({ tone = "info", title, children, action }: { tone?: "info" | "error" | "warn"; title: ReactNode; children?: ReactNode; action?: ReactNode }) {
  const styles = { info: "bg-jade-soft border-jade", error: "bg-coral-soft border-coral", warn: "bg-marigold-soft border-marigold" }[tone];
  return (
    <div role={tone === "error" ? "alert" : "status"} className={cx("rounded-xl border-l-4 px-4 py-3", styles)}>
      <p className="font-semibold">{title}</p>
      {children ? <div className="mt-0.5 text-[0.9375rem] text-ink-soft">{children}</div> : null}
      {action ? <div className="mt-2">{action}</div> : null}
    </div>
  );
}

export function PageTitle({ eyebrow, title, children, back }: { eyebrow?: ReactNode; title: ReactNode; children?: ReactNode; back?: { href: string; label: string } }) {
  return (
    <header className="flex flex-col gap-1 pt-2">
      {back && (
        <Link href={back.href} className="-ml-2 mb-1 inline-flex min-h-11 w-fit items-center gap-1 rounded-lg px-2 font-semibold text-jade hover:bg-jade-soft">
          <svg aria-hidden width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
            <path d="M15 5l-7 7 7 7" />
          </svg>
          {back.label}
        </Link>
      )}
      {eyebrow && <p className="label">{eyebrow}</p>}
      <div className="flex items-end justify-between gap-3">
        <h1 className="text-[1.75rem] leading-tight font-bold tracking-tight sm:text-[2rem]">{title}</h1>
        {children}
      </div>
    </header>
  );
}

export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="card flex flex-col items-center gap-2 px-6 py-10 text-center">
      <p className="text-lg font-semibold">{title}</p>
      {children && <div className="max-w-sm text-ink-soft">{children}</div>}
    </div>
  );
}

/**
 * A member's balance as a diverging bar around a centre line: right and jade
 * when the group owes them, left and coral when they owe. The sign and words
 * are always printed too.
 */
export function BalanceBar({ paise, max }: { paise: number; max: number }) {
  const pct = max ? Math.min(50, (Math.abs(paise) / max) * 50) : 0;
  return (
    <span aria-hidden className="relative block h-2 w-full rounded-full bg-sunken">
      <span className="absolute top-[-3px] left-1/2 h-[14px] w-px bg-line" />
      {paise !== 0 && (
        <span
          className={cx("absolute top-0 h-2 rounded-full", paise > 0 ? "bg-jade" : "bg-coral")}
          style={paise > 0 ? { left: "50%", width: `${Math.max(pct, 1.5)}%` } : { right: "50%", width: `${Math.max(pct, 1.5)}%` }}
        />
      )}
    </span>
  );
}
