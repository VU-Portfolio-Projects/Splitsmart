import type { Metadata } from "next";
import QRCode from "qrcode";
import { PaymentCard } from "@/components/PaymentCard";
import { SettleGraph } from "@/components/SettleGraph";
import { Notice, PageTitle } from "@/components/ui";
import { loadGroup } from "@/server/load";
import { requireUser } from "@/server/session";

export const metadata: Metadata = { title: "Settle up" };

export default async function SettlePage({ params }: PageProps<"/groups/[id]/settle">) {
  const { id } = await params;
  const me = await requireUser();
  const g = await loadGroup(id, me.id);
  const person = (uid: string) => g.members.find((m) => m.id === uid)!;
  const qr = await Promise.all(
    g.settlePlan.map((p) => (p.upiLink && p.from === me.id ? QRCode.toString(p.upiLink, { type: "svg", margin: 0, errorCorrectionLevel: "M", color: { dark: "#14201c", light: "#ffffff" } }) : null)),
  );
  // Your own payments first, then ones paid to you, then everyone else's.
  const order = (p: { from: string; to: string }) => (p.from === me.id ? 0 : p.to === me.id ? 1 : 2);
  const plan = g.settlePlan.map((p, i) => ({ ...p, qr: qr[i] ?? null })).sort((a, b) => order(a) - order(b));

  return (
    <div className="flex flex-col gap-5">
      <PageTitle eyebrow={`${g.emoji} ${g.name}`} title="Settle up" back={{ href: `/groups/${g.id}`, label: g.name }} />
      <div className="grid gap-5 lg:grid-cols-[22rem_minmax(0,1fr)] lg:items-start">
        <section className="card order-last p-5 lg:sticky lg:top-8 lg:order-none" aria-label="Before and after simplifying">
          <SettleGraph people={g.members.map((m) => ({ id: m.id, name: m.name }))} before={g.directPayments} after={g.settlePlan} />
        </section>
        <section aria-label="Payments" className="flex flex-col gap-3">
          {plan.length === 0 && <Notice title="All settled">Everyone in {g.name} is even.</Notice>}
          <ul className="flex flex-col gap-3">
            {plan.map((p) => (
              <PaymentCard key={`${p.from}-${p.to}-${p.amountPaise}`} groupId={g.id} from={person(p.from)} to={person(p.to)} amountPaise={p.amountPaise} upiLink={p.upiLink} qrSvg={p.qr} meId={me.id} />
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}
