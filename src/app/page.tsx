import Link from "next/link";
import { redirect } from "next/navigation";
import { tryDemo } from "@/app/actions";
import { RegisterForm, SignInForm } from "@/components/AuthForms";
import { SettleGraph } from "@/components/SettleGraph";
import { SubmitButton } from "@/components/SubmitButton";
import { Logo, Notice } from "@/components/ui";
import { currentUser } from "@/server/session";

// A picture of the Goa trip: ten tangled payments become four.
const people = ["Kabir Shah", "Asha Rao", "Rohan Kulkarni", "Meera Iyer", "Priya Nair"].map((name, i) => ({ id: String(i), name }));
const after = [
  { from: "4", to: "0", amountPaise: 8250_00 },
  { from: "2", to: "0", amountPaise: 5050_00 },
  { from: "3", to: "0", amountPaise: 5040_00 },
  { from: "1", to: "0", amountPaise: 1160_00 },
];

export default async function Home({ searchParams }: PageProps<"/">) {
  if (await currentUser()) redirect("/groups");
  const sp = await searchParams;
  const mode = sp.mode === "register" ? "register" : "signin";
  const error = typeof sp.error === "string" ? sp.error : null;

  return (
    <main className="mx-auto grid min-h-dvh max-w-6xl content-center gap-8 px-5 pt-[max(env(safe-area-inset-top),1.5rem)] pb-12 lg:grid-cols-[1.1fr_0.9fr] lg:gap-x-16 lg:gap-y-8 lg:px-10">
      <section className="flex flex-col gap-6 lg:col-start-1 lg:row-start-1">
        <Logo />
        <h1 className="text-[2.6rem] leading-[1.02] font-extrabold tracking-[-0.035em] [font-stretch:92%] sm:text-6xl lg:text-7xl">
          Shared money, without the awkward reminders.
        </h1>
        <p className="max-w-xl text-lg text-ink-soft sm:text-xl">
          Split rent, trips and dinners exactly to the paisa. Then settle up over UPI in as few payments as possible.
        </p>
      </section>

      <section className="flex flex-col gap-6 lg:col-start-1 lg:row-start-2" aria-label="Why SplitSmart">
        <ul className="grid max-w-xl gap-3 text-[0.9375rem] sm:grid-cols-3">
          <li className="card p-4">
            <p className="money text-xl font-bold">₹333.34</p>
            <p className="text-ink-soft">₹1,000 three ways still adds up to ₹1,000.</p>
          </li>
          <li className="card p-4">
            <p className="text-xl font-bold">10 → 4</p>
            <p className="text-ink-soft">payments to settle a five-person trip.</p>
          </li>
          <li className="card p-4">
            <p className="text-xl font-bold">One tap</p>
            <p className="text-ink-soft">opens your UPI app with the amount filled in.</p>
          </li>
        </ul>
        <div aria-hidden className="hidden max-w-xs opacity-90 lg:block">
          <SettleGraph people={people} before={[]} after={after} interactive={false} size={300} />
        </div>
      </section>

      <section className="card flex flex-col gap-5 self-center p-5 sm:p-7 lg:col-start-2 lg:row-span-2 lg:row-start-1" aria-labelledby="start">
        <div className="flex flex-col gap-2">
          <h2 id="start" className="text-xl font-bold">
            See it with real-looking data
          </h2>
          <p className="text-ink-soft">You get your own copy of a flat, a Goa trip and office lunches. Change anything; nobody else sees it, and it&apos;s deleted after two days.</p>
        </div>
        {error && <Notice tone="warn" title={error} />}
        <form action={tryDemo}>
          <input type="hidden" name="as" value="asha" />
          <SubmitButton className="w-full" pendingLabel="Setting up your demo…">
            Try the demo as Asha
          </SubmitButton>
        </form>

        <div className="flex items-center gap-3 text-sm text-ink-soft">
          <span className="h-px flex-1 bg-line" />
          or use your own account
          <span className="h-px flex-1 bg-line" />
        </div>

        {mode === "signin" ? <SignInForm /> : <RegisterForm />}
        <p className="text-center text-[0.9375rem] text-ink-soft">
          {mode === "signin" ? (
            <>
              New here?{" "}
              <Link className="font-semibold text-jade underline-offset-4 hover:underline" href="/?mode=register">
                Create an account
              </Link>
            </>
          ) : (
            <>
              Have an account?{" "}
              <Link className="font-semibold text-jade underline-offset-4 hover:underline" href="/">
                Sign in
              </Link>
            </>
          )}
        </p>
      </section>
    </main>
  );
}
