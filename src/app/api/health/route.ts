import { getDb } from "@/server/app-db";

/** Liveness plus a round trip to the database. */
export async function GET() {
  try {
    await getDb().query("SELECT 1");
    return Response.json({ ok: true }, { headers: { "cache-control": "no-store" } });
  } catch {
    return Response.json({ ok: false }, { status: 503, headers: { "cache-control": "no-store" } });
  }
}
