"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { parseRupees } from "@/lib/format";
import { login, register, sessionUser, startDemo, switchDemoPerson } from "@/server/accounts";
import { getDb, service } from "@/server/app-db";
import { DemoLimitError, type DemoKey } from "@/server/demo";
import { CATEGORIES, HttpError, type SplitInput } from "@/server/service";
import { clearSession, requireUser, setSession } from "@/server/session";

export interface FormState {
  error?: string;
  fields?: Record<string, string>;
  ok?: string;
}

/** Turns expected failures into a message for the form; anything else is a real error. */
function fail(e: unknown): FormState {
  if (e instanceof HttpError || e instanceof DemoLimitError) return { error: e.message };
  console.error(e);
  return { error: "Something went wrong on our side. Try again." };
}

const str = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();
const done = () => revalidatePath("/", "layout");

// ---- signing in ---------------------------------------------------------------

export async function tryDemo(formData: FormData) {
  const as = (str(formData, "as") || "asha") as DemoKey;
  let userId: string;
  try {
    userId = await startDemo(getDb(), as);
  } catch (e) {
    if (e instanceof DemoLimitError) redirect(`/?error=${encodeURIComponent(e.message)}`);
    throw e;
  }
  await setSession(userId, { demo: true });
  redirect("/groups");
}

export async function signIn(_: FormState, formData: FormData): Promise<FormState> {
  const email = str(formData, "email");
  const password = String(formData.get("password") ?? "");
  if (!email || !password) return { error: "Enter your email and password.", fields: { email } };
  let userId: string;
  try {
    userId = await login(getDb(), email, password);
  } catch (e) {
    return { ...fail(e), fields: { email } };
  }
  const me = await sessionUser(getDb(), userId);
  await setSession(userId, { demo: !!me?.demo });
  redirect("/groups");
}

const Register = z.object({
  name: z.string().trim().min(1, "Tell us your name.").max(60),
  email: z.email("Enter a full email address.").trim().toLowerCase(),
  password: z.string().min(8, "Use at least 8 characters for the password."),
});

export async function createAccount(_: FormState, formData: FormData): Promise<FormState> {
  const fields = { name: str(formData, "name"), email: str(formData, "email") };
  const r = Register.safeParse({ ...fields, password: formData.get("password") ?? "" });
  if (!r.success) return { error: r.error.issues[0]?.message, fields };
  let userId: string;
  try {
    userId = await register(getDb(), r.data);
  } catch (e) {
    return { ...fail(e), fields };
  }
  await setSession(userId, { demo: false });
  redirect("/groups");
}

export async function signOut() {
  await clearSession();
  redirect("/");
}

export async function switchPerson(formData: FormData) {
  const me = await requireUser();
  const to = await switchDemoPerson(getDb(), me.id, str(formData, "userId"));
  await setSession(to, { demo: true });
  done();
  const back = str(formData, "back");
  redirect(back.startsWith("/") && !back.startsWith("//") ? back : "/groups");
}

// ---- groups --------------------------------------------------------------------

export async function createGroup(_: FormState, formData: FormData): Promise<FormState> {
  const me = await requireUser();
  const fields = { name: str(formData, "name"), emoji: str(formData, "emoji") || "👥", emails: str(formData, "emails") };
  if (!fields.name) return { error: 'Give the group a name, like "Flat 302" or "Goa trip".', fields };
  if (fields.name.length > 40) return { error: "Keep the name under 40 characters.", fields };
  const emails = fields.emails.split(/[\s,;]+/).filter(Boolean);
  if (emails.length > 30) return { error: "Add up to 30 people at a time.", fields };
  let id: string;
  try {
    id = (await service().createGroup(me.id, fields.name, fields.emoji.slice(0, 8), emails)).id;
  } catch (e) {
    return { ...fail(e), fields };
  }
  done();
  redirect(`/groups/${id}`);
}

export async function addMember(_: FormState, formData: FormData): Promise<FormState> {
  const me = await requireUser();
  const groupId = str(formData, "groupId");
  const email = str(formData, "email");
  if (!z.email().safeParse(email).success) return { error: "Enter a full email address.", fields: { email } };
  try {
    await service().assertMember(groupId, me.id);
    await service().addMemberByEmail(groupId, me.id, email);
  } catch (e) {
    return { ...fail(e), fields: { email } };
  }
  done();
  return { ok: `Added ${email}.` };
}

// ---- expenses ------------------------------------------------------------------

export async function addExpense(_: FormState, formData: FormData): Promise<FormState> {
  const me = await requireUser();
  const groupId = str(formData, "groupId");
  const fields = Object.fromEntries([...formData.entries()].filter(([k]) => !k.startsWith("$")).map(([k, v]) => [k, String(v)]));
  const description = str(formData, "description");
  const amountPaise = parseRupees(str(formData, "amount"));
  const category = str(formData, "category");
  const spentOn = str(formData, "spentOn");
  if (!description) return { error: 'Say what it was for, like "Dinner at Toit".', fields };
  if (description.length > 80) return { error: "Keep the description under 80 characters.", fields };
  if (!amountPaise) return { error: "Enter an amount, like 1,250 or 899.50.", fields };
  if (amountPaise > 10_00_00_000) return { error: "That's more than ₹1 crore.", fields };
  if (!(CATEGORIES as readonly string[]).includes(category)) return { error: "Pick a category.", fields };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(spentOn)) return { error: "Pick the date it was spent.", fields };

  const type = str(formData, "splitType");
  const memberIds = formData.getAll("member").map(String);
  let split: SplitInput;
  if (type === "exact") {
    split = { type, amounts: Object.fromEntries(memberIds.map((id) => [id, parseRupees(str(formData, `exact:${id}`)) ?? 0])) };
  } else if (type === "shares") {
    split = { type, shares: Object.fromEntries(memberIds.map((id) => [id, Math.max(0, Math.min(20, Number(str(formData, `shares:${id}`)) || 0))])) };
  } else {
    split = { type: "equal", userIds: formData.getAll("include").map(String) };
  }
  try {
    await service().addExpense(groupId, me.id, { description, amountPaise, category: category as (typeof CATEGORIES)[number], paidBy: str(formData, "paidBy"), spentOn, split }, str(formData, "idempotencyKey") || null);
  } catch (e) {
    return { ...fail(e), fields };
  }
  done();
  redirect(`/groups/${groupId}?added=1`);
}

export async function deleteExpense(formData: FormData) {
  const me = await requireUser();
  const groupId = str(formData, "groupId");
  await service().deleteExpense(groupId, me.id, str(formData, "expenseId"));
  done();
  redirect(`/groups/${groupId}`);
}

// ---- settling up -------------------------------------------------------------------

export async function recordPayment(_: FormState, formData: FormData): Promise<FormState> {
  const me = await requireUser();
  const groupId = str(formData, "groupId");
  const amountPaise = Number(str(formData, "amountPaise"));
  const method = str(formData, "method") === "upi" ? "upi" : "cash";
  try {
    await service().recordSettlement(groupId, me.id, { from: str(formData, "from"), to: str(formData, "to"), amountPaise, method }, str(formData, "idempotencyKey") || null);
  } catch (e) {
    return fail(e);
  }
  done();
  return { ok: "Recorded. Balances are up to date." };
}

// ---- monthly bills -------------------------------------------------------------------

export async function addMonthlyBill(_: FormState, formData: FormData): Promise<FormState> {
  const me = await requireUser();
  const groupId = str(formData, "groupId");
  const fields = Object.fromEntries([...formData.entries()].filter(([k]) => !k.startsWith("$")).map(([k, v]) => [k, String(v)]));
  const description = str(formData, "description");
  const amountPaise = parseRupees(str(formData, "amount"));
  const day = Number(str(formData, "dayOfMonth"));
  const category = str(formData, "category");
  if (!description) return { error: 'Name the bill, like "Rent" or "Wi-Fi".', fields };
  if (!amountPaise) return { error: "Enter the monthly amount, like 1,178.82.", fields };
  if (!Number.isInteger(day) || day < 1 || day > 28) return { error: "Pick a day from 1 to 28, so it happens every month.", fields };
  if (!(CATEGORIES as readonly string[]).includes(category)) return { error: "Pick a category.", fields };
  try {
    await service().addRecurring(groupId, me.id, {
      description,
      amountPaise,
      category: category as (typeof CATEGORIES)[number],
      paidBy: str(formData, "paidBy"),
      userIds: formData.getAll("include").map(String),
      dayOfMonth: day,
    });
  } catch (e) {
    return { ...fail(e), fields };
  }
  done();
  redirect(`/groups/${groupId}?tab=monthly`);
}

export async function stopMonthlyBill(formData: FormData) {
  const me = await requireUser();
  const groupId = str(formData, "groupId");
  await service().stopRecurring(groupId, me.id, str(formData, "billId"));
  done();
  redirect(`/groups/${groupId}?tab=monthly`);
}

// ---- you -------------------------------------------------------------------------

export async function saveUpi(_: FormState, formData: FormData): Promise<FormState> {
  const me = await requireUser();
  const upi = str(formData, "upiId");
  try {
    const u = await service().updateUpi(me.id, upi || null);
    done();
    return { ok: u.upiId ? "Saved. Friends can now pay you straight from SplitSmart." : "UPI ID removed.", fields: { upiId: upi } };
  } catch (e) {
    return { ...fail(e), fields: { upiId: upi } };
  }
}
