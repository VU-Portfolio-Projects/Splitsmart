import { useState } from "react";
import { KeyboardAvoidingView, Platform, View } from "react-native";
import { ApiError } from "@/lib/api";
import { useSession } from "@/lib/session";
import { color, space } from "@/lib/theme";
import { Button, Field, Notice, Screen, T } from "./ui";

export default function SignIn() {
  const { signIn } = useSession();
  const [email, setEmail] = useState("asha@splitsmart.app");
  const [password, setPassword] = useState("splitsmart");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      await signIn(email.trim(), password);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Couldn't sign in. Try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={{ flex: 1 }}>
      <Screen>
        <View style={{ paddingTop: space.xxl * 2, gap: space.md }}>
          <View style={{ flexDirection: "row", gap: 6, alignItems: "center" }}>
            <View style={{ width: 14, height: 28, backgroundColor: color.jade, borderTopLeftRadius: 14, borderBottomLeftRadius: 14 }} />
            <View style={{ width: 14, height: 28, backgroundColor: color.marigold, borderTopRightRadius: 14, borderBottomRightRadius: 14 }} />
            <T v="heading" style={{ marginLeft: 6 }}>
              SplitSmart
            </T>
          </View>
          <T v="display" role="header">
            Shared money, without the awkward reminders.
          </T>
          <T muted>Split rent, trips and dinners exactly to the paisa, then settle up over UPI in as few payments as possible.</T>
        </View>
        <View style={{ gap: space.md, marginTop: space.lg }}>
          <Field label="Email" value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" autoComplete="email" />
          <Field label="Password" value={password} onChangeText={setPassword} secureTextEntry autoComplete="password" onSubmitEditing={submit} />
          {error && <Notice tone="error" title={error} />}
          <Button label="Sign in" onPress={submit} loading={busy} />
          <T v="small" muted style={{ textAlign: "center" }}>
            Demo account filled in. Others: rohan@, priya@, kabir@ or meera@splitsmart.app, same password.
          </T>
        </View>
      </Screen>
    </KeyboardAvoidingView>
  );
}
