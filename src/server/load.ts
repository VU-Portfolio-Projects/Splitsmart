import "server-only";
import { notFound } from "next/navigation";
import { service } from "./app-db";
import { HttpError } from "./service";

/** A group the signed-in person belongs to, or the 404 page (never a hint that it exists). */
export async function loadGroup(groupId: string, viewerId: string) {
  try {
    return await service().groupDetail(groupId, viewerId);
  } catch (e) {
    if (e instanceof HttpError && e.statusCode === 404) notFound();
    throw e;
  }
}

export type GroupDetail = Awaited<ReturnType<typeof loadGroup>>;
