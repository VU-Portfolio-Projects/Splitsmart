import { useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { Pressable, View, Platform } from "react-native";
import Svg, { Path, Rect } from "react-native-svg";
import { Card, Loading, Notice, Screen, T } from "@/components/ui";
import type { Summary } from "@/lib/api";
import { monthName, rupees } from "@/lib/format";
import { useApi } from "@/lib/session";
import { color, radius, space } from "@/lib/theme";

const LABEL: Record<string, string> = {
  food: "Food",
  groceries: "Groceries",
  rent: "Rent",
  utilities: "Bills",
  travel: "Travel",
  shopping: "Shopping",
  entertainment: "Going out",
  other: "Other",
};

function shiftMonth(m: string, by: number) {
  const [y, mo] = m.split("-").map(Number) as [number, number];
  const d = new Date(Date.UTC(y, mo - 1 + by, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

export default function SummaryScreen() {
  const current = new Date().toISOString().slice(0, 7);
  const [month, setMonth] = useState(current);
  const { data, error, reload } = useApi<Summary>(`/summary?month=${month}`);
  useFocusEffect(
    useCallback(() => {
      void reload();
    }, [reload]),
  );

  return (
    <Screen>
      <View style={{ paddingTop: space.lg, gap: space.sm }}>
        <T v="label" muted>
          Your share of spending across all groups
        </T>
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
          <MonthButton label="‹" a11y="Previous month" onPress={() => setMonth(shiftMonth(month, -1))} />
          <T v="title" role="header">
            {monthName(month)}
          </T>
          <MonthButton label="›" a11y="Next month" disabled={month >= current} onPress={() => setMonth(shiftMonth(month, 1))} />
        </View>
      </View>
      {error && <Notice tone="error" title="Couldn't load this month">{error}</Notice>}
      {!data && !error && <Loading />}
      {data && (
        <>
          <Card style={{ gap: space.sm }}>
            <T v="label" muted>
              Your share
            </T>
            <T v="display">{rupees(data.yourSharePaise)}</T>
            <T v="small" muted>
              {data.changeRatio == null
                ? "Nothing to compare with last month."
                : Math.abs(data.changeRatio) < 0.05
                  ? "About the same as last month."
                  : `${Math.round(Math.abs(data.changeRatio) * 100)}% ${data.changeRatio > 0 ? "more" : "less"} than last month (${rupees(data.previousMonthSharePaise)}).`}
            </T>
            <T v="small" muted>
              You paid {rupees(data.youPaidPaise)} upfront for your groups this month.
            </T>
            <DailyBars month={month} daily={data.daily} />
          </Card>

          <Card style={{ gap: space.md }}>
            <T v="heading">By category</T>
            {data.byCategory.length === 0 && <T muted>No spending recorded this month.</T>}
            {data.byCategory.map((c) => (
              <View key={c.category} style={{ gap: 6 }} accessible={Platform.OS !== "web"} aria-label={`${LABEL[c.category] ?? c.category}: ${rupees(c.amountPaise)}, ${Math.round(c.share * 100)} percent`}>
                <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
                  <T>{LABEL[c.category] ?? c.category}</T>
                  <T v="bodyStrong">{rupees(c.amountPaise)}</T>
                </View>
                <View style={{ height: 8, borderRadius: 4, backgroundColor: color.sunken, overflow: "hidden" }}>
                  <View style={{ width: `${Math.max(2, c.share * 100)}%`, height: 8, borderRadius: 4, backgroundColor: color.jade }} />
                </View>
              </View>
            ))}
          </Card>
        </>
      )}
    </Screen>
  );
}

function MonthButton({ label, a11y, onPress, disabled }: { label: string; a11y: string; onPress: () => void; disabled?: boolean }) {
  return (
    <Pressable
      role="button"
      aria-label={a11y}
      aria-disabled={!!disabled}
      onPress={disabled ? undefined : onPress}
      style={{ width: 44, height: 44, borderRadius: radius.pill, alignItems: "center", justifyContent: "center", backgroundColor: color.card, borderWidth: 1, borderColor: color.line, opacity: disabled ? 0.35 : 1 }}
    >
      <Svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke={color.ink} strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round">
        <Path d={label === "‹" ? "M15 5l-7 7 7 7" : "M9 5l7 7-7 7"} />
      </Svg>
    </Pressable>
  );
}

/** One thin bar per day of the month; days with no spending stay as a faint tick. */
function DailyBars({ month, daily }: { month: string; daily: Summary["daily"] }) {
  const [y, m] = month.split("-").map(Number) as [number, number];
  const days = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const byDay = new Map(daily.map((d) => [Number(d.date.slice(8, 10)), d.amountPaise]));
  const max = Math.max(1, ...daily.map((d) => d.amountPaise));
  const W = 300;
  const H = 64;
  const bw = W / days;
  return (
    <View accessible={Platform.OS !== "web"} aria-label={`Daily spending, ${daily.length} days with expenses`} style={{ marginTop: space.sm }}>
      <Svg width="100%" height={H} viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none">
        {Array.from({ length: days }, (_, i) => {
          const v = byDay.get(i + 1) ?? 0;
          const h = v ? Math.max(4, (Math.sqrt(v) / Math.sqrt(max)) * (H - 2)) : 2;
          return <Rect key={i} x={i * bw + bw * 0.18} y={H - h} width={bw * 0.64} height={h} rx={1.5} fill={v ? color.jade : color.line} />;
        })}
      </Svg>
      <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
        <T v="label" muted>
          1
        </T>
        <T v="label" muted>
          {days}
        </T>
      </View>
    </View>
  );
}
