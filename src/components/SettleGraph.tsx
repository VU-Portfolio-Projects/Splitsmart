"use client";

import { Fragment, useId, useMemo, useState } from "react";
import { avatarColor, firstName, initials, rupeesShort } from "@/lib/format";

interface Person {
  id: string;
  name: string;
}
interface Edge {
  from: string;
  to: string;
  amountPaise: number;
}

/**
 * The group drawn as a circle of people with arrows for who pays whom.
 * "Before" is everyone paying back whoever paid for them; "Simplified" is
 * SplitSmart's plan. Switching cross-fades the two (instantly with reduced motion).
 */
export function SettleGraph({ people, before, after, size = 300, interactive = true }: { people: Person[]; before: Edge[]; after: Edge[]; size?: number; interactive?: boolean }) {
  const [mode, setMode] = useState<"before" | "after">("after");
  const name = useId();

  const pos = useMemo(() => {
    const r = size / 2 - 62;
    const c = size / 2;
    return new Map(
      people.map((p, i) => {
        const a = -Math.PI / 2 + (i / people.length) * Math.PI * 2;
        return [p.id, { x: c + r * Math.cos(a), y: c + r * Math.sin(a) }];
      }),
    );
  }, [people, size]);

  const max = Math.max(1, ...before.map((e) => e.amountPaise), ...after.map((e) => e.amountPaise));
  const nodeR = 21;

  const edges = (list: Edge[], cls: string) =>
    list.map((e, i) => {
      const a = pos.get(e.from);
      const b = pos.get(e.to);
      if (!a || !b) return null;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const len = Math.hypot(dx, dy) || 1;
      const ux = dx / len;
      const uy = dy / len;
      const w = 1.5 + (e.amountPaise / max) * 5;
      const head = 7 + w;
      const x1 = a.x + ux * (nodeR + 3);
      const y1 = a.y + uy * (nodeR + 3);
      const x2 = b.x - ux * (nodeR + 4 + head);
      const y2 = b.y - uy * (nodeR + 4 + head);
      const tipX = b.x - ux * (nodeR + 3);
      const tipY = b.y - uy * (nodeR + 3);
      const px = -uy * head * 0.55;
      const py = ux * head * 0.55;
      return (
        <Fragment key={i}>
          <line x1={x1} y1={y1} x2={x2} y2={y2} className={cls} strokeWidth={w} strokeLinecap="round" />
          <path d={`M${tipX},${tipY} L${x2 + px},${y2 + py} L${x2 - px},${y2 - py} Z`} className={cls} style={{ stroke: "none" }} fill="currentColor" />
        </Fragment>
      );
    });

  const who = (id: string) => firstName(people.find((p) => p.id === id)?.name ?? "");
  const describe = (list: Edge[]) => list.map((e) => `${who(e.from)} pays ${who(e.to)} ${rupeesShort(e.amountPaise)}`).join(". ");

  return (
    <div className="flex flex-col items-center gap-3">
      {interactive && (
        <fieldset className="grid w-full grid-cols-2 gap-1 rounded-xl bg-sunken p-1">
          <legend className="sr-only">Compare payments</legend>
          {(
            [
              ["before", `Before: ${before.length}`],
              ["after", `Simplified: ${after.length}`],
            ] as const
          ).map(([k, label]) => (
            <label key={k} className={`flex min-h-10 cursor-pointer items-center justify-center rounded-lg text-[0.9375rem] font-medium has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-[var(--focus)] ${mode === k ? "bg-surface font-semibold shadow-card" : "text-ink-soft"}`}>
              <input type="radio" name={name} value={k} checked={mode === k} onChange={() => setMode(k)} className="sr-only" />
              {label}
            </label>
          ))}
        </fieldset>
      )}
      <svg
        role="img"
        aria-label={mode === "after" ? `Simplified plan, ${after.length} payments. ${describe(after)}` : `Without simplifying, ${before.length} payments. ${describe(before)}`}
        viewBox={`0 0 ${size} ${size}`}
        className="h-auto w-full max-w-[320px]"
      >
        <g className="graph-layer text-ink-faint" style={{ opacity: mode === "before" ? 1 : 0 }} stroke="currentColor">
          {edges(before, "")}
        </g>
        <g className="graph-layer text-jade" style={{ opacity: mode === "after" ? 1 : 0 }} stroke="currentColor">
          {edges(after, "")}
        </g>
        {people.map((p) => {
          const at = pos.get(p.id)!;
          const ox = at.x - size / 2;
          const oy = at.y - size / 2;
          const ol = Math.hypot(ox, oy) || 1;
          const lx = at.x + (ox / ol) * (nodeR + 13);
          const ly = at.y + (oy / ol) * (nodeR + 13) + 4;
          return (
            <Fragment key={p.id}>
              <circle cx={at.x} cy={at.y} r={nodeR} fill={avatarColor(p.name)} stroke="var(--surface)" strokeWidth={3} />
              <text x={at.x} y={at.y + 5} textAnchor="middle" fontSize={14} fontWeight={700} fill="#fff">
                {initials(p.name)}
              </text>
              <text x={lx} y={ly} textAnchor={Math.abs(ox) < 8 ? "middle" : ox > 0 ? "start" : "end"} fontSize={12} fontWeight={500} fill="var(--ink-soft)">
                {firstName(p.name)}
              </text>
            </Fragment>
          );
        })}
      </svg>
      {interactive && (
        <p className="text-center text-[0.9375rem] text-ink-soft">
          {before.length > after.length
            ? `${before.length} payments become ${after.length}. Everyone ends up exactly even.`
            : after.length === 0
              ? "Everyone is even. Nothing to settle."
              : "This group is already as simple as it gets."}
        </p>
      )}
    </div>
  );
}
