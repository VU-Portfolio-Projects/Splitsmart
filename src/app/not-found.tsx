import Link from "next/link";

export default function NotFound() {
  return (
    <main className="mx-auto flex min-h-[60dvh] max-w-md flex-col justify-center gap-4 px-5">
      <h1 className="text-3xl font-bold">Not here</h1>
      <p className="text-ink-soft">That page or group doesn&apos;t exist, or you&apos;re not in it.</p>
      <Link className="btn btn-primary w-fit" href="/groups">
        Your groups
      </Link>
    </main>
  );
}
