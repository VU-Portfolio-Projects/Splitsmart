import { handleSchedule } from "@vercel/schedules";
import { runDaily } from "@/server/accounts";
import { getDb } from "@/server/app-db";

/**
 * Daily job, run by the Vercel schedule "daily" in vercel.json at 00:30 India
 * time. It has the `schedule/v1beta` trigger, so it is a private function: only
 * Vercel's scheduler can invoke it.
 *
 * Monthly bills are already added whenever someone opens a group; this catches
 * up groups nobody opened, and deletes demo copies past their 48 hours.
 * Idempotent, so a repeated delivery is harmless.
 */
export const POST = handleSchedule(async (metadata) => {
  const r = await runDaily(getDb());
  console.log(`[splitsmart] ${metadata.name} ${metadata.executionId}: added ${r.billsAdded} monthly bills, deleted ${r.demosDeleted} demo copies`);
});
