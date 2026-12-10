import type { Metadata } from "next";
import { NewGroupForm } from "@/components/NewGroupForm";
import { PageTitle } from "@/components/ui";
import { requireUser } from "@/server/session";

export const metadata: Metadata = { title: "New group" };

export default async function NewGroupPage() {
  const me = await requireUser();
  return (
    <div className="mx-auto flex max-w-xl flex-col gap-5">
      <PageTitle title="New group" back={{ href: "/groups", label: "Groups" }} />
      <NewGroupForm demo={!!me.demo} />
    </div>
  );
}
