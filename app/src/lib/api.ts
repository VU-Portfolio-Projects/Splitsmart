import AsyncStorage from "@react-native-async-storage/async-storage";

export const API_URL = process.env.EXPO_PUBLIC_API_URL ?? "http://localhost:4500";

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

export interface User {
  id: string;
  name: string;
  email: string;
  upiId: string | null;
}

export interface GroupSummary {
  id: string;
  name: string;
  emoji: string;
  memberCount: number;
  myBalancePaise: number;
  lastActivity: string | null;
}

export interface Member extends User {
  balancePaise: number;
}

export interface Expense {
  id: string;
  description: string;
  amountPaise: number;
  category: string;
  paidBy: string;
  spentOn: string;
  splitType: "equal" | "exact" | "shares";
  recurring: boolean;
  mySharePaise: number;
}

export interface PlannedPayment {
  from: string;
  to: string;
  amountPaise: number;
  upiLink: string | null;
}

export interface Group {
  id: string;
  name: string;
  emoji: string;
  members: Member[];
  myBalancePaise: number;
  settlePlan: PlannedPayment[];
  paymentsWithoutSimplifying: number;
  directPayments: Array<{ from: string; to: string; amountPaise: number }>;
  expenses: Expense[];
  settlements: Array<{ id: string; from: string; to: string; amountPaise: number; method: string; createdAt: string }>;
  recurring: Array<{ id: string; description: string; amountPaise: number; category: string; paidBy: string; dayOfMonth: number; nextDue: string }>;
  totalSpentPaise: number;
}

export interface Summary {
  month: string;
  yourSharePaise: number;
  youPaidPaise: number;
  previousMonthSharePaise: number;
  changeRatio: number | null;
  byCategory: Array<{ category: string; amountPaise: number; share: number }>;
  daily: Array<{ date: string; amountPaise: number }>;
}

const TOKEN_KEY = "splitsmart.token";
let token: string | null = null;

export async function loadToken() {
  token = await AsyncStorage.getItem(TOKEN_KEY).catch(() => null);
  return token;
}
export async function saveToken(t: string | null) {
  token = t;
  if (t) await AsyncStorage.setItem(TOKEN_KEY, t).catch(() => {});
  else await AsyncStorage.removeItem(TOKEN_KEY).catch(() => {});
}

export async function api<T>(path: string, init: { method?: string; body?: unknown; idempotencyKey?: string } = {}): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${API_URL}${path}`, {
      method: init.method ?? "GET",
      headers: {
        ...(init.body !== undefined ? { "content-type": "application/json" } : {}),
        ...(token ? { authorization: `Bearer ${token}` } : {}),
        ...(init.idempotencyKey ? { "idempotency-key": init.idempotencyKey } : {}),
      },
      body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
    });
  } catch {
    throw new ApiError(0, "offline", "Can't reach SplitSmart. Check your connection and try again.");
  }
  if (res.status === 204) return undefined as T;
  const body = await res.json().catch(() => null);
  if (!res.ok) throw new ApiError(res.status, body?.error?.code ?? "error", body?.error?.message ?? "Something went wrong. Try again.");
  return body as T;
}

export const newKey = () => `app-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
