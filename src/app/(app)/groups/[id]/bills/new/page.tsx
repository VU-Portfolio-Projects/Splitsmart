import type { Metadata } from "next";
import { BillForm } from "@/components/BillForm";
import { PageTitle } from "@/components/ui";
import { loadGroup } from "@/server/load";
import { requireUser } from "@/server/session";

export const metadata: Metadata = { title: "Add a monthly bill" };

export default async function NewBillPage({ params }: PageProps<"/groups/[id]/bills/new">) {
  const { id } = await params;
  const me = await requireUser();
  const g = await loadGroup(id, me.id);
  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-5">
      <PageTitle eyebrow={`${g.emoji} ${g.name}`} title="Add a monthly bill" back={{ href: `/groups/${g.id}?tab=monthly`, label: g.name }} />
      <p className="text-ink-soft">Rent, Wi-Fi or a cook&apos;s salary: set it up once and SplitSmart adds it on its day every month, even if nobody opens the app.</p>
      <BillForm groupId={g.id} members={g.members.map((m) => ({ id: m.id, name: m.name }))} meId={me.id} />
    </div>
  );
}
