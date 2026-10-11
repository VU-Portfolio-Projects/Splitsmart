import * as Clipboard from "expo-clipboard";
import { useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Linking, Platform, View } from "react-native";
import { SettleGraph } from "@/components/SettleGraph";
import { Avatar, Button, Card, Loading, Notice, Screen, T } from "@/components/ui";
import { ApiError, api, newKey, type Group, type PlannedPayment } from "@/lib/api";
import { firstName, rupees } from "@/lib/format";
import { useApi, useSession } from "@/lib/session";
import { space } from "@/lib/theme";

export default function Settle() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { user } = useSession();
  const { data: g, reload } = useApi<Group>(`/groups/${id}`);
  const [busy, setBusy] = useState<number | null>(null);
  const [message, setMessage] = useState<{ tone: "info" | "error"; title: string; body?: string } | null>(null);

  if (!g) return <Loading />;
  const person = (uid: string) => g.members.find((m) => m.id === uid)!;
  const you = (uid: string) => (uid === user?.id ? "You" : firstName(person(uid).name));

  const markPaid = async (p: PlannedPayment, i: number, method: "upi" | "cash") => {
    setBusy(i);
    setMessage(null);
    try {
      await api(`/groups/${id}/settlements`, { method: "POST", idempotencyKey: newKey(), body: { from: p.from, to: p.to, amountPaise: p.amountPaise, method } });
      setMessage({ tone: "info", title: `Recorded: ${you(p.from)} paid ${p.to === user?.id ? "you" : firstName(person(p.to).name)} ${rupees(p.amountPaise)}` });
      await reload();
    } catch (e) {
      setMessage({ tone: "error", title: "Couldn't record that payment", body: e instanceof ApiError ? e.message : undefined });
    } finally {
      setBusy(null);
    }
  };

  const payWithUpi = async (p: PlannedPayment) => {
    if (!p.upiLink) return;
    if (Platform.OS === "web") {
      // A browser can't open UPI apps; copy the link and explain.
      await Clipboard.setStringAsync(p.upiLink);
      setMessage({ tone: "info", title: "UPI link copied", body: "On a phone this opens your UPI app with the amount filled in. Once you've paid, come back and tap \"I've paid\"." });
      return;
    }
    // openURL rather than canOpenURL: Android 11+ hides other apps from canOpenURL unless declared.
    try {
      await Linking.openURL(p.upiLink);
    } catch {
      setMessage({ tone: "error", title: "No UPI app found", body: `Pay ${rupees(p.amountPaise)} to ${person(p.to).upiId} from any UPI app, then tap "I've paid".` });
    }
  };

  return (
    <Screen>
      <Card>
        <SettleGraph people={g.members} before={g.directPayments} after={g.settlePlan} />
      </Card>
      {message && <Notice tone={message.tone} title={message.title}>{message.body}</Notice>}
      <View style={{ gap: space.md }}>
        {g.settlePlan.length === 0 && <Notice title="All settled">Everyone in {g.name} is even.</Notice>}
        {g.settlePlan.map((p, i) => {
          const mine = p.from === user?.id;
          const toMe = p.to === user?.id;
          return (
            <Card key={`${p.from}${p.to}`} style={{ gap: space.md }}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: space.md }}>
                <Avatar name={person(p.from).name} />
                <View style={{ flex: 1 }}>
                  <T v="bodyStrong">
                    {you(p.from)} {mine ? "pay" : "pays"} {toMe ? "you" : firstName(person(p.to).name)}
                  </T>
                  <T v="small" muted>
                    {person(p.to).upiId ? `UPI: ${person(p.to).upiId}` : `${firstName(person(p.to).name)} hasn't added a UPI ID`}
                  </T>
                </View>
                <T v="heading">{rupees(p.amountPaise)}</T>
              </View>
              {mine && p.upiLink && <Button kind="settle" label={`Pay ${rupees(p.amountPaise)} with UPI`} onPress={() => void payWithUpi(p)} />}
              {(mine || toMe) && (
                <Button
                  kind="secondary"
                  loading={busy === i}
                  label={mine ? "I've paid" : `${firstName(person(p.from).name)} paid me`}
                  accessibilityHint="Records the payment so balances update"
                  onPress={() => void markPaid(p, i, mine && p.upiLink ? "upi" : "cash")}
                />
              )}
              {!mine && !toMe && (
                <T v="small" muted>
                  Only {firstName(person(p.from).name)} or {firstName(person(p.to).name)} can record this one.
                </T>
              )}
            </Card>
          );
        })}
      </View>
    </Screen>
  );
}
