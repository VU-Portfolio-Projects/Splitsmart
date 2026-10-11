import { Link, router, useFocusEffect } from "expo-router";
import { useCallback } from "react";
import { Pressable, View, Platform } from "react-native";
import { Balance, Button, Card, Loading, Notice, Screen, T } from "@/components/ui";
import type { GroupSummary } from "@/lib/api";
import { firstName, rupees, shortDate } from "@/lib/format";
import { useApi, useSession } from "@/lib/session";
import { color, radius, space } from "@/lib/theme";

interface GroupsResponse {
  groups: GroupSummary[];
  totals: { youAreOwedPaise: number; youOwePaise: number };
}

export default function Groups() {
  const { user } = useSession();
  const { data, error, reload } = useApi<GroupsResponse>("/groups");
  useFocusEffect(
    useCallback(() => {
      void reload();
    }, [reload]),
  );

  return (
    <Screen>
      <View style={{ gap: space.xs, paddingTop: space.lg }}>
        <T v="label" muted>
          Hi {firstName(user?.name ?? "")}
        </T>
        <T v="title" role="header">
          Your groups
        </T>
      </View>

      {error && <Notice tone="error" title="Couldn't load your groups" action={<Button kind="secondary" label="Try again" onPress={() => void reload()} />}>{error}</Notice>}
      {!data && !error && <Loading />}

      {data && (
        <>
          <View style={{ flexDirection: "row", gap: space.md }}>
            <Totals label="You're owed" paise={data.totals.youAreOwedPaise} tone="owed" />
            <Totals label="You owe" paise={data.totals.youOwePaise} tone="owe" />
          </View>

          <View style={{ gap: space.md }}>
            {data.groups.length === 0 && (
              <Card style={{ alignItems: "center", gap: space.sm, paddingVertical: space.xxl }}>
                <T v="heading">No groups yet</T>
                <T muted style={{ textAlign: "center" }}>
                  Start one for your flat, a trip, or office lunches, then add the people you share costs with.
                </T>
              </Card>
            )}
            {data.groups.map((g) => (
              <Link key={g.id} href={`/group/${g.id}`} asChild>
                <Pressable role="link" style={({ pressed }) => [{ opacity: pressed ? 0.85 : 1 }]}>
                  <Card style={{ flexDirection: "row", alignItems: "center", gap: space.md }}>
                    <View style={{ width: 48, height: 48, borderRadius: radius.md, backgroundColor: color.sunken, alignItems: "center", justifyContent: "center" }}>
                      <T v="title">{g.emoji}</T>
                    </View>
                    <View style={{ flex: 1, gap: 2 }}>
                      <T v="bodyStrong" numberOfLines={1}>
                        {g.name}
                      </T>
                      <T v="small" muted>
                        {g.memberCount} people{g.lastActivity ? `, last expense ${shortDate(g.lastActivity)}` : ""}
                      </T>
                    </View>
                    <Balance paise={g.myBalancePaise} align="right" />
                  </Card>
                </Pressable>
              </Link>
            ))}
          </View>
          <Button kind="secondary" label="Start a new group" onPress={() => router.push("/group/new")} />
        </>
      )}
    </Screen>
  );
}

function Totals({ label, paise, tone }: { label: string; paise: number; tone: "owed" | "owe" }) {
  return (
    <View
      accessible={Platform.OS !== "web"}
      aria-label={`${label} ${rupees(paise)} in total`}
      style={{ flex: 1, padding: space.lg, borderRadius: radius.lg, backgroundColor: tone === "owed" ? color.jade : color.card, borderWidth: 1, borderColor: tone === "owed" ? color.jade : color.line, gap: 4 }}
    >
      <T v="label" style={{ color: tone === "owed" ? color.jadeSoft : color.inkSoft }}>
        {label}
      </T>
      <T v="title" style={{ color: tone === "owed" ? color.white : paise > 0 ? color.coral : color.ink }}>
        {rupees(paise).replace(/\.\d\d$/, "")}
      </T>
    </View>
  );
}
