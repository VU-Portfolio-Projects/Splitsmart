"use client";

import Link from "next/link";

export default function ErrorPage({ retry }: { error: Error & { digest?: string }; retry: () => void }) {
  return (
    <main className="mx-auto flex min-h-[60dvh] max-w-md flex-col justify-center gap-4 px-5">
      <h1 className="text-3xl font-bold">Something went wrong</h1>
      <p className="text-ink-soft">That didn&apos;t load. Nothing was saved twice: payments and expenses are protected against repeats.</p>
      <div className="flex gap-3">
        <button type="button" className="btn btn-primary" onClick={() => retry()}>
          Try again
        </button>
        <Link className="btn btn-secondary" href="/groups">
          Your groups
        </Link>
      </div>
    </main>
  );
}
