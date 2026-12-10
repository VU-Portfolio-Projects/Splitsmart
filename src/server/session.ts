import "server-only";
import { jwtVerify, SignJWT } from "jose";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { env } from "@/env";
import { sessionUser, type SessionUser } from "./accounts";
import { getDb } from "./app-db";
import { DEMO_HOURS } from "./demo";

const COOKIE = "splitsmart_session";
const REAL_DAYS = 30;

const key = () => new TextEncoder().encode(env().SESSION_SECRET);

/** Signs the person in with a signed, http-only cookie. Server Actions only. */
export async function setSession(userId: string, opts: { demo: boolean }) {
  const maxAge = opts.demo ? DEMO_HOURS * 3600 : REAL_DAYS * 86_400;
  const token = await new SignJWT({})
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(userId)
    .setIssuedAt()
    .setExpirationTime(`${maxAge}s`)
    .sign(key());
  (await cookies()).set(COOKIE, token, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge });
}

export async function clearSession() {
  (await cookies()).delete(COOKIE);
}

/** The signed-in person for this request, or null. Memoised per request. */
export const currentUser = cache(async (): Promise<SessionUser | null> => {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, key(), { algorithms: ["HS256"] });
    return payload.sub ? await sessionUser(getDb(), payload.sub) : null;
  } catch {
    return null;
  }
});

/** The signed-in person, or a redirect to the sign-in page. */
export async function requireUser(): Promise<SessionUser> {
  const u = await currentUser();
  if (!u) redirect("/?signedOut=1");
  return u;
}
