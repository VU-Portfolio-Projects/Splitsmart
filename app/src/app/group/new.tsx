import { router } from "expo-router";
import { useState } from "react";
import { Pressable, View } from "react-native";
import { Button, Field, Notice, Screen, T } from "@/components/ui";
import { ApiError, api } from "@/lib/api";
import { color, radius, space } from "@/lib/theme";

const EMOJI = ["🏠", "🏖️", "🍱", "🎉", "🚗", "🏔️", "🎓", "👥"];

export default function NewGroup() {
  const [name, setName] = useState("");
  const [emoji, setEmoji] = useState("🏠");
  const [emails, setEmails] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const create = async () => {
    if (!name.trim()) return setError("Give the group a name, like \"Flat 302\" or \"Goa trip\".");
    const memberEmails = emails.split(/[\s,;]+/).map((e) => e.trim()).filter(Boolean);
    setBusy(true);
    setError(null);
    try {
      const g = await api<{ id: string }>("/groups", { method: "POST", body: { name: name.trim(), emoji, memberEmails } });
      router.replace(`/group/${g.id}`);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Couldn't create the group. Try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen>
      <Field label="Group name" value={name} onChangeText={setName} placeholder="Flat 302" autoFocus />
      <View style={{ gap: space.sm }}>
        <T v="label">Icon</T>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.sm }}>
          {EMOJI.map((e) => (
            <Pressable
              key={e}
              role="radio"
              aria-checked={e === emoji}
              aria-label={`Icon ${e}`}
              onPress={() => setEmoji(e)}
              style={{ width: 48, height: 48, borderRadius: radius.md, alignItems: "center", justifyContent: "center", backgroundColor: e === emoji ? color.jadeSoft : color.card, borderWidth: 1.5, borderColor: e === emoji ? color.jade : color.line }}
            >
              <T v="heading">{e}</T>
            </Pressable>
          ))}
        </View>
      </View>
      <Field
        label="Add people by email"
        value={emails}
        onChangeText={setEmails}
        placeholder="rohan@splitsmart.app, priya@splitsmart.app"
        autoCapitalize="none"
        hint="They need a SplitSmart account. You can add more people later."
        multiline
      />
      {error && <Notice tone="error" title={error} />}
      <Button label="Create group" onPress={create} loading={busy} />
    </Screen>
  );
}
