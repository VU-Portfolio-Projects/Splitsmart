import type { Metadata } from "next";
import { signOut } from "@/app/actions";
import { DemoSwitcher } from "@/components/DemoSwitcher";
import { SubmitButton } from "@/components/SubmitButton";
import { UpiForm } from "@/components/UpiForm";
import { Avatar, PageTitle } from "@/components/ui";
import { requireUser } from "@/server/session";

export const metadata: Metadata = { title: "You" };

export default async function YouPage() {
  const me = await requireUser();
  return (
    <div className="mx-auto flex max-w-xl flex-col gap-5">
      <PageTitle title="You" />
      <div className="flex items-center gap-4">
        <Avatar name={me.name} size={60} />
        <div className="min-w-0">
          <p className="text-xl font-bold">{me.name}</p>
          <p className="truncate text-ink-soft">{me.email}</p>
        </div>
      </div>
      {me.demo && (
        <section className="rounded-[var(--radius-card)] border border-marigold/50 bg-marigold-soft p-5" aria-label="Demo">
          <DemoSwitcher me={me} />
        </section>
      )}
      <section className="card flex flex-col gap-3 p-5" aria-labelledby="upi">
        <h2 id="upi" className="text-lg font-semibold">
          Get paid back faster
        </h2>
        <p className="text-ink-soft">Add your UPI ID and anyone who owes you gets a one-tap &quot;Pay with UPI&quot; button with the amount filled in. SplitSmart never handles the money itself.</p>
        <UpiForm upiId={me.upiId} />
      </section>
      <section className="card flex flex-col gap-2 p-5" aria-labelledby="install">
        <h2 id="install" className="text-lg font-semibold">
          Put it on your home screen
        </h2>
        <p className="text-ink-soft">On Android, open the browser menu and choose &quot;Install app&quot;. On iPhone, tap Share, then &quot;Add to Home Screen&quot;. It opens full screen like any other app.</p>
      </section>
      <form action={signOut}>
        <SubmitButton kind="danger" className="w-full">
          {me.demo ? "Leave the demo" : "Sign out"}
        </SubmitButton>
      </form>
    </div>
  );
}
