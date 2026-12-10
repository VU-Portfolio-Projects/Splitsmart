import type { Metadata } from "next";
import { ExpenseForm } from "@/components/ExpenseForm";
import { PageTitle } from "@/components/ui";
import { todayInIndia } from "@/lib/format";
import { loadGroup } from "@/server/load";
import { requireUser } from "@/server/session";

export const metadata: Metadata = { title: "Add an expense" };

export default async function AddExpensePage({ params }: PageProps<"/groups/[id]/add">) {
  const { id } = await params;
  const me = await requireUser();
  const g = await loadGroup(id, me.id);
  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-5">
      <PageTitle eyebrow={`${g.emoji} ${g.name}`} title="Add an expense" back={{ href: `/groups/${g.id}`, label: g.name }} />
      <ExpenseForm groupId={g.id} members={g.members.map((m) => ({ id: m.id, name: m.name }))} meId={me.id} today={todayInIndia()} />
    </div>
  );
}
