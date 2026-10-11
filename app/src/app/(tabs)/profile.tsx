import { useState } from "react";
import { View } from "react-native";
import { Avatar, Button, Card, Field, Notice, Screen, T } from "@/components/ui";
import { ApiError, api, type User } from "@/lib/api";
import { useSession } from "@/lib/session";
import { space } from "@/lib/theme";

export default function Profile() {
  const { user, setUser, signOut } = useSession();
  const [upi, setUpi] = useState(user?.upiId ?? "");
  const [status, setStatus] = useState<{ tone: "info" | "error"; text: string } | null>(null);
  const [saving, setSaving] = useState(false);
  if (!user) return null;

  const save = async () => {
    setSaving(true);
    setStatus(null);
    try {
      const u = await api<User>("/me", { method: "PATCH", body: { upiId: upi.trim() || null } });
      setUser(u);
      setStatus({ tone: "info", text: u.upiId ? "Saved. Friends can now pay you straight from SplitSmart." : "UPI ID removed." });
    } catch (e) {
      setStatus({ tone: "error", text: e instanceof ApiError ? e.message : "Couldn't save. Try again." });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Screen>
      <View style={{ paddingTop: space.lg, flexDirection: "row", alignItems: "center", gap: space.md }}>
        <Avatar name={user.name} size={56} />
        <View>
          <T v="title">{user.name}</T>
          <T muted>{user.email}</T>
        </View>
      </View>
      <Card style={{ gap: space.md }}>
        <T v="heading">Get paid back faster</T>
        <T v="small" muted>
          Add your UPI ID and anyone who owes you gets a one-tap "Pay with UPI" button with the amount filled in. SplitSmart never handles the money itself.
        </T>
        <Field label="Your UPI ID" value={upi} onChangeText={setUpi} placeholder="yourname@okbank" autoCapitalize="none" autoCorrect={false} />
        {status && <Notice tone={status.tone} title={status.text} />}
        <Button label="Save UPI ID" onPress={save} loading={saving} />
      </Card>
      <Button kind="danger" label="Sign out" onPress={() => void signOut()} />
    </Screen>
  );
}
