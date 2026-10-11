import { Stack, router, useFocusEffect, useLocalSearchParams } from "expo-router";
import { useCallback, useState } from "react";
import { Pressable, ScrollView, View, Platform } from "react-native";
import { Avatar, Balance, Button, Card, Loading, Notice, Screen, Segmented, T } from "@/components/ui";
import type { Group } from "@/lib/api";
import { firstName, rupees, shortDate } from "@/lib/format";
import { useApi, useSession } from "@/lib/session";
import { color, radius, space } from "@/lib/theme";

const CATEGORY_LABEL: Record<string, string> = {
  food: "Food",
  groceries: "Groceries",
  rent: "Rent",
  utilities: "Bills",
  travel: "Travel",
  shopping: "Shopping",
  entertainment: "Going out",
  other: "Other",
};

export default function GroupScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { user } = useSession();
  const { data: g, error, reload } = useApi<Group>(`/groups/${id}`);
  const [tab, setTab] = useState<"expenses" | "balances" | "bills">("expenses");
  useFocusEffect(
    useCallback(() => {
      void reload();
    }, [reload]),
  );

  if (error && !g) return <Screen><Notice tone="error" title="Couldn't open this group" action={<Button kind="secondary" label="Try again" onPress={() => void reload()} />}>{error}</Notice></Screen>;
  if (!g) return <Loading />;

  const name = (uid: string) => (uid === user?.id ? "You" : firstName(g.members.find((m) => m.id === uid)?.name ?? "Someone"));
  const myPayments = g.settlePlan.filter((p) => p.from === user?.id);

  return (
    <>
      <Stack.Screen options={{ title: g.name }} />
      <Screen>
        <Card style={{ gap: space.lg }}>
          <View style={{ flexDirection: "row", alignItems: "flex-start", justifyContent: "space-between" }}>
            <Balance paise={g.myBalancePaise} size="lg" />
            <T v="title">{g.emoji}</T>
          </View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space.md }}>
            {g.members.map((m) => (
              <View key={m.id} style={{ alignItems: "center", gap: 4, width: 64 }} accessible={Platform.OS !== "web"} aria-label={`${m.name}: ${m.balancePaise > 0 ? "is owed" : m.balancePaise < 0 ? "owes" : "settled"} ${rupees(Math.abs(m.balancePaise))}`}>
                <Avatar name={m.name} size={44} ring={m.balancePaise > 0 ? color.jadeSoft : m.balancePaise < 0 ? color.coralSoft : undefined} />
                <T v="label" numberOfLines={1}>
                  {m.id === user?.id ? "You" : firstName(m.name)}
                </T>
                <T v="label" style={{ color: m.balancePaise > 0 ? color.jade : m.balancePaise < 0 ? color.coral : color.inkFaint }}>
                  {m.balancePaise === 0 ? "even" : `${m.balancePaise > 0 ? "+" : "−"}${rupees(Math.abs(m.balancePaise)).replace(/\.\d\d$/, "")}`}
                </T>
              </View>
            ))}
          </ScrollView>
          {g.settlePlan.length > 0 ? (
            <Button
              kind="settle"
              label={myPayments.length ? `Settle up: you pay ${myPayments.length === 1 ? rupees(myPayments[0]!.amountPaise) : `${myPayments.length} people`}` : `Settle up in ${g.settlePlan.length} payment${g.settlePlan.length > 1 ? "s" : ""}`}
              onPress={() => router.push(`/group/${g.id}/settle`)}
            />
          ) : (
            <Notice title="Everyone's even">Nothing to settle in this group right now.</Notice>
          )}
        </Card>

        <Segmented
          label="Group view"
          value={tab}
          onChange={setTab}
          options={[
            ["expenses", "Expenses"],
            ["balances", "Payments"],
            ["bills", `Monthly${g.recurring.length ? ` (${g.recurring.length})` : ""}`],
          ]}
        />

        {tab === "expenses" && (
          <View style={{ gap: space.sm }}>
            {g.expenses.length === 0 && <T muted>No expenses yet. Add the first one and SplitSmart will keep the balances.</T>}
            {g.expenses.map((e) => (
              <View key={e.id} style={{ flexDirection: "row", gap: space.md, alignItems: "center", paddingVertical: space.sm, borderBottomWidth: 1, borderBottomColor: color.line }}>
                <View style={{ width: 44, alignItems: "center" }}>
                  <T v="label" muted>
                    {shortDate(e.spentOn)}
                  </T>
                </View>
                <View style={{ flex: 1, gap: 2 }}>
                  <T v="bodyStrong" numberOfLines={1}>
                    {e.description}
                  </T>
                  <T v="small" muted>
                    {name(e.paidBy)} paid {rupees(e.amountPaise)}
                    {e.recurring ? ", monthly" : ""}
                    {e.splitType !== "equal" ? `, split by ${e.splitType === "exact" ? "amount" : "shares"}` : ""}
                  </T>
                </View>
                <ExpenseImpact paidByMe={e.paidBy === user?.id} amount={e.amountPaise} myShare={e.mySharePaise} />
              </View>
            ))}
          </View>
        )}

        {tab === "balances" && (
          <View style={{ gap: space.sm }}>
            <T v="small" muted>
              Payments already made in this group.
            </T>
            {g.settlements.length === 0 && <T muted>No one has settled up yet.</T>}
            {g.settlements.map((s) => (
              <View key={s.id} style={{ flexDirection: "row", justifyContent: "space-between", paddingVertical: space.sm, borderBottomWidth: 1, borderBottomColor: color.line }}>
                <T>
                  {name(s.from)} paid {name(s.to) === "You" ? "you" : name(s.to)}
                  <T v="small" muted>
                    {"  "}
                    {s.method === "upi" ? "UPI" : "cash"}, {shortDate(s.createdAt)}
                  </T>
                </T>
                <T v="bodyStrong">{rupees(s.amountPaise)}</T>
              </View>
            ))}
          </View>
        )}

        {tab === "bills" && (
          <View style={{ gap: space.sm }}>
            <T v="small" muted>
              These are added automatically each month, split equally.
            </T>
            {g.recurring.length === 0 && <T muted>No monthly bills. Rent, Wi-Fi or a cook's salary can be added once and forgotten.</T>}
            {g.recurring.map((b) => (
              <Card key={b.id} style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
                <View style={{ gap: 2 }}>
                  <T v="bodyStrong">{b.description}</T>
                  <T v="small" muted>
                    {CATEGORY_LABEL[b.category] ?? b.category}, paid by {name(b.paidBy)}. Next on {shortDate(b.nextDue)}
                  </T>
                </View>
                <T v="bodyStrong">{rupees(b.amountPaise)}</T>
              </Card>
            ))}
          </View>
        )}
      </Screen>
      <Pressable
        role="button"
        aria-label="Add an expense"
        onPress={() => router.push(`/group/${g.id}/add`)}
        style={({ pressed }) => ({
          position: "absolute",
          right: space.lg,
          bottom: space.xl,
          height: 56,
          paddingHorizontal: space.xl,
          borderRadius: radius.pill,
          backgroundColor: pressed ? color.jadeDeep : color.jade,
          alignItems: "center",
          justifyContent: "center",
          flexDirection: "row",
          gap: space.sm,



          boxShadow: "0 4px 10px rgba(0,0,0,0.2)",
          elevation: 4,
        })}
      >
        <T v="title" style={{ color: color.white, lineHeight: 28 }}>
          +
        </T>
        <T v="bodyStrong" style={{ color: color.white }}>
          Add expense
        </T>
      </Pressable>
    </>
  );
}

/** What this expense did to *your* balance, in words and numbers. */
function ExpenseImpact({ paidByMe, amount, myShare }: { paidByMe: boolean; amount: number; myShare: number }) {
  if (paidByMe) {
    const lent = amount - myShare;
    return (
      <View style={{ alignItems: "flex-end" }}>
        <T v="label" style={{ color: color.jade }}>
          you lent
        </T>
        <T v="bodyStrong" style={{ color: color.jade }}>
          {rupees(lent)}
        </T>
      </View>
    );
  }
  if (myShare === 0)
    return (
      <T v="label" muted>
        not involved
      </T>
    );
  return (
    <View style={{ alignItems: "flex-end" }}>
      <T v="label" style={{ color: color.coral }}>
        your share
      </T>
      <T v="bodyStrong" style={{ color: color.coral }}>
        {rupees(myShare)}
      </T>
    </View>
  );
}
