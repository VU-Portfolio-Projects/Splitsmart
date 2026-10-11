import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import { Pressable, View } from "react-native";
import { Avatar, Button, Field, Loading, Notice, Screen, Segmented, T } from "@/components/ui";
import { ApiError, api, newKey, type Group } from "@/lib/api";
import { firstName, parseRupees, rupees, todayIso } from "@/lib/format";
import { useApi, useSession } from "@/lib/session";
import { color, radius, space } from "@/lib/theme";

const CATEGORIES: Array<[string, string]> = [
  ["food", "Food"],
  ["groceries", "Groceries"],
  ["rent", "Rent"],
  ["utilities", "Bills"],
  ["travel", "Travel"],
  ["shopping", "Shopping"],
  ["entertainment", "Going out"],
  ["other", "Other"],
];

type SplitType = "equal" | "exact" | "shares";

export default function AddExpense() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { user } = useSession();
  const { data: g } = useApi<Group>(`/groups/${id}`);

  const [description, setDescription] = useState("");
  const [amountText, setAmountText] = useState("");
  const [category, setCategory] = useState("food");
  const [paidBy, setPaidBy] = useState(user!.id);
  const [splitType, setSplitType] = useState<SplitType>("equal");
  const [included, setIncluded] = useState<Set<string>>(new Set());
  const [exact, setExact] = useState<Record<string, string>>({});
  const [shares, setShares] = useState<Record<string, number>>({});
  const [preview, setPreview] = useState<Record<string, number> | null>(null);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [errors, setErrors] = useState<{ description?: string; amount?: string }>({});
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  // One key per attempt, so a retry after a timeout can't add the expense twice.
  const [attempt] = useState(newKey);

  useEffect(() => {
    if (g) {
      setIncluded(new Set(g.members.map((m) => m.id)));
      setShares(Object.fromEntries(g.members.map((m) => [m.id, 1])));
    }
  }, [g]);

  const amountPaise = parseRupees(amountText);

  const split = useMemo(() => {
    if (!g) return null;
    if (splitType === "equal") return { type: "equal" as const, userIds: g.members.filter((m) => included.has(m.id)).map((m) => m.id) };
    if (splitType === "shares") return { type: "shares" as const, shares: Object.fromEntries(g.members.map((m) => [m.id, shares[m.id] ?? 0])) };
    return { type: "exact" as const, amounts: Object.fromEntries(g.members.map((m) => [m.id, parseRupees(exact[m.id] ?? "") ?? 0])) };
  }, [g, splitType, included, shares, exact]);

  // Ask the server for the exact paise split, so what you see is exactly what gets saved.
  useEffect(() => {
    if (!amountPaise || !split) {
      setPreview(null);
      setPreviewError(null);
      return;
    }
    const t = setTimeout(async () => {
      try {
        const r = await api<{ shares: Array<{ userId: string; amountPaise: number }> }>(`/groups/${id}/split-preview`, { method: "POST", body: { amountPaise, split } });
        setPreview(Object.fromEntries(r.shares.map((s) => [s.userId, s.amountPaise])));
        setPreviewError(null);
      } catch (e) {
        setPreview(null);
        setPreviewError(e instanceof ApiError ? e.message : null);
      }
    }, 250);
    return () => clearTimeout(t);
  }, [amountPaise, split, id]);

  if (!g) return <Loading />;

  const exactTotal = g.members.reduce((a, m) => a + (parseRupees(exact[m.id] ?? "") ?? 0), 0);

  const save = async () => {
    const e: typeof errors = {};
    if (!description.trim()) e.description = "Say what it was for, like \"Dinner at Toit\".";
    if (!amountPaise) e.amount = "Enter an amount, like 1,250 or 899.50.";
    setErrors(e);
    if (Object.keys(e).length || !split) return;
    setSaving(true);
    setSaveError(null);
    try {
      await api(`/groups/${id}/expenses`, {
        method: "POST",
        idempotencyKey: attempt,
        body: { description: description.trim(), amountPaise, category, paidBy, spentOn: todayIso(), split },
      });
      router.back();
    } catch (err) {
      setSaveError(err instanceof ApiError ? err.message : "Couldn't save. Try again.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Screen>
      <Field label="What was it for?" value={description} onChangeText={setDescription} placeholder="Dinner at Toit" error={errors.description} autoFocus />
      <Field
        label="Amount (₹)"
        value={amountText}
        onChangeText={setAmountText}
        placeholder="0.00"
        keyboardType="decimal-pad"
        error={errors.amount}
        style={{ fontSize: 28, minHeight: 64 }}
      />

      <View style={{ gap: space.sm }}>
        <T v="label">Category</T>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.sm }}>
          {CATEGORIES.map(([k, label]) => (
            <Chip key={k} label={label} on={category === k} onPress={() => setCategory(k)} />
          ))}
        </View>
      </View>

      <View style={{ gap: space.sm }}>
        <T v="label">Paid by</T>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.sm }}>
          {g.members.map((m) => (
            <Chip key={m.id} label={m.id === user?.id ? "You" : firstName(m.name)} on={paidBy === m.id} onPress={() => setPaidBy(m.id)} />
          ))}
        </View>
      </View>

      <View style={{ gap: space.sm }}>
        <T v="label">Split</T>
        <Segmented
          label="How to split"
          value={splitType}
          onChange={setSplitType}
          options={[
            ["equal", "Equally"],
            ["exact", "By amount"],
            ["shares", "By shares"],
          ]}
        />
        <View style={{ backgroundColor: color.card, borderRadius: radius.lg, borderWidth: 1, borderColor: color.line }}>
          {g.members.map((m, i) => {
            const share = preview?.[m.id];
            return (
              <View key={m.id} style={{ flexDirection: "row", alignItems: "center", gap: space.md, padding: space.md, borderTopWidth: i ? 1 : 0, borderTopColor: color.line }}>
                <Avatar name={m.name} size={32} />
                <T style={{ flex: 1 }}>{m.id === user?.id ? "You" : m.name}</T>
                {splitType === "equal" && (
                  <Pressable
                    role="checkbox"
                    aria-checked={included.has(m.id)}
                    aria-label={`Include ${m.name}`}
                    onPress={() => {
                      const next = new Set(included);
                      if (next.has(m.id)) next.delete(m.id);
                      else next.add(m.id);
                      setIncluded(next);
                    }}
                    style={{ flexDirection: "row", alignItems: "center", gap: space.sm }}
                  >
                    <T v="bodyStrong" style={{ color: included.has(m.id) ? color.ink : color.inkFaint, minWidth: 90, textAlign: "right" }}>
                      {included.has(m.id) ? (share != null ? rupees(share) : "—") : "not in"}
                    </T>
                    <View style={{ width: 24, height: 24, borderRadius: 6, borderWidth: 2, borderColor: included.has(m.id) ? color.jade : color.line, backgroundColor: included.has(m.id) ? color.jade : "transparent", alignItems: "center", justifyContent: "center" }}>
                      {included.has(m.id) && <T v="label" style={{ color: color.white }}>✓</T>}
                    </View>
                  </Pressable>
                )}
                {splitType === "exact" && (
                  <Field
                    label={`${m.name}'s amount`}
                    value={exact[m.id] ?? ""}
                    onChangeText={(v) => setExact({ ...exact, [m.id]: v })}
                    keyboardType="decimal-pad"
                    placeholder="0"
                    style={{ width: 110, textAlign: "right", minHeight: 42 }}
                  />
                )}
                {splitType === "shares" && (
                  <View style={{ flexDirection: "row", alignItems: "center", gap: space.sm }}>
                    <Stepper value={shares[m.id] ?? 0} onChange={(v) => setShares({ ...shares, [m.id]: v })} label={m.name} />
                    <T v="small" muted style={{ minWidth: 84, textAlign: "right" }}>
                      {share != null ? rupees(share) : "—"}
                    </T>
                  </View>
                )}
              </View>
            );
          })}
        </View>
        {splitType === "exact" && amountPaise != null && (
          <T v="small" style={{ color: exactTotal === amountPaise ? color.jade : color.coral }}>
            {exactTotal === amountPaise
              ? "Adds up exactly."
              : exactTotal < amountPaise
                ? `${rupees(amountPaise - exactTotal)} left to assign.`
                : `${rupees(exactTotal - amountPaise)} more than the total.`}
          </T>
        )}
        {previewError && splitType !== "exact" && <T v="small" style={{ color: color.coral }}>{previewError}</T>}
        {splitType === "equal" && preview && new Set(Object.values(preview)).size > 1 && (
          <T v="small" muted>
            It doesn't divide evenly, so the extra paise go to the first people listed. Every share adds up to the exact total.
          </T>
        )}
      </View>

      {saveError && <Notice tone="error" title="Not saved">{saveError}</Notice>}
      <Button label="Save expense" onPress={save} loading={saving} />
    </Screen>
  );
}

function Chip({ label, on, onPress }: { label: string; on: boolean; onPress: () => void }) {
  return (
    <Pressable
      role="radio"
      aria-checked={on}
      onPress={onPress}
      style={{ paddingHorizontal: space.md, minHeight: 38, justifyContent: "center", borderRadius: radius.pill, borderWidth: 1.5, borderColor: on ? color.jade : color.line, backgroundColor: on ? color.jadeSoft : color.card }}
    >
      <T v="label" style={{ color: on ? color.jadeDeep : color.ink }}>
        {label}
      </T>
    </Pressable>
  );
}

function Stepper({ value, onChange, label }: { value: number; onChange: (v: number) => void; label: string }) {
  const btn = (text: string, next: number, a11y: string) => (
    <Pressable role="button" aria-label={a11y} onPress={() => onChange(Math.max(0, Math.min(20, next)))} style={{ width: 32, height: 32, borderRadius: 16, backgroundColor: color.sunken, alignItems: "center", justifyContent: "center" }}>
      <T v="bodyStrong">{text}</T>
    </Pressable>
  );
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: space.sm }} aria-label={`${label}: ${value} shares`}>
      {btn("−", value - 1, `Fewer shares for ${label}`)}
      <T v="bodyStrong" style={{ minWidth: 18, textAlign: "center" }}>
        {value}
      </T>
      {btn("+", value + 1, `More shares for ${label}`)}
    </View>
  );
}
