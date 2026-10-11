import type { ReactNode } from "react";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type StyleProp,
  type TextInputProps,
  type TextStyle,
  type ViewStyle,
  Platform,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { balanceWords, initials, rupees } from "@/lib/format";
import { avatarColor, color, font, radius, space } from "@/lib/theme";

type Variant = "display" | "title" | "heading" | "body" | "bodyStrong" | "small" | "label";

const variants: Record<Variant, TextStyle> = {
  display: { fontFamily: font.heavy, fontSize: 40, lineHeight: 44, letterSpacing: -1 },
  title: { fontFamily: font.bold, fontSize: 26, lineHeight: 30, letterSpacing: -0.5 },
  heading: { fontFamily: font.semibold, fontSize: 18, lineHeight: 24 },
  body: { fontFamily: font.regular, fontSize: 16, lineHeight: 22 },
  bodyStrong: { fontFamily: font.semibold, fontSize: 16, lineHeight: 22 },
  small: { fontFamily: font.regular, fontSize: 14, lineHeight: 19 },
  label: { fontFamily: font.medium, fontSize: 13, lineHeight: 17 },
};

export function T({ v = "body", style, children, muted, numberOfLines, role }: { v?: Variant; style?: StyleProp<TextStyle>; children: ReactNode; muted?: boolean; numberOfLines?: number; role?: "header" }) {
  return (
    <Text role={role === "header" ? "heading" : undefined} numberOfLines={numberOfLines} style={[{ color: muted ? color.inkSoft : color.ink }, variants[v], style]}>
      {children}
    </Text>
  );
}

export function Screen({ children, scroll = true, padded = true }: { children: ReactNode; scroll?: boolean; padded?: boolean }) {
  const insets = useSafeAreaInsets();
  const inner = <View style={[styles.screenInner, padded && { paddingHorizontal: space.lg }, { paddingBottom: insets.bottom + 96 }]}>{children}</View>;
  return <View style={styles.screen}>{scroll ? <ScrollView contentContainerStyle={{ flexGrow: 1 }}>{inner}</ScrollView> : inner}</View>;
}

export function Card({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[styles.card, style]}>{children}</View>;
}

export function Button({
  label,
  onPress,
  kind = "primary",
  loading,
  disabled,
  icon,
  accessibilityHint,
}: {
  label: string;
  onPress: () => void;
  kind?: "primary" | "settle" | "secondary" | "ghost" | "danger";
  loading?: boolean;
  disabled?: boolean;
  icon?: ReactNode;
  accessibilityHint?: string;
}) {
  const palette = {
    primary: { bg: color.jade, fg: color.white, border: color.jade },
    settle: { bg: color.marigold, fg: color.ink, border: color.marigold },
    secondary: { bg: color.card, fg: color.ink, border: color.line },
    ghost: { bg: "transparent", fg: color.jade, border: "transparent" },
    danger: { bg: color.card, fg: color.coral, border: color.coralSoft },
  }[kind];
  const off = disabled || loading;
  return (
    <Pressable
      role="button"
      aria-disabled={!!off} aria-busy={!!loading}
      accessibilityHint={accessibilityHint}
      onPress={off ? undefined : onPress}
      style={({ pressed }) => [styles.button, { backgroundColor: palette.bg, borderColor: palette.border, opacity: off ? 0.55 : pressed ? 0.85 : 1 }]}
    >
      {loading ? <ActivityIndicator color={palette.fg} /> : icon}
      <Text style={[styles.buttonText, { color: palette.fg }]}>{label}</Text>
    </Pressable>
  );
}

export function Avatar({ name, size = 36, ring }: { name: string; size?: number; ring?: string }) {
  return (
    <View
      aria-hidden
      importantForAccessibility="no"
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: avatarColor(name),
        alignItems: "center",
        justifyContent: "center",
        borderWidth: ring ? 3 : 0,
        borderColor: ring,
      }}
    >
      <Text style={{ color: color.white, fontFamily: font.bold, fontSize: size * 0.38 }}>{initials(name)}</Text>
    </View>
  );
}

/** A balance with its meaning in words: "you're owed ₹1,240.00". */
export function Balance({ paise, size = "md", align = "left" }: { paise: number; size?: "md" | "lg"; align?: "left" | "right" }) {
  const w = balanceWords(paise);
  const tone = w.tone === "owed" ? color.jade : w.tone === "owe" ? color.coral : color.inkSoft;
  return (
    <View style={{ alignItems: align === "right" ? "flex-end" : "flex-start" }} accessible={Platform.OS !== "web"} aria-label={w.tone === "even" ? "All settled" : `${w.label} ${rupees(Math.abs(paise))}`}>
      <T v="label" style={{ color: tone }}>
        {w.label}
      </T>
      {w.tone !== "even" && (
        <T v={size === "lg" ? "display" : "bodyStrong"} style={{ color: tone }}>
          {rupees(Math.abs(paise))}
        </T>
      )}
    </View>
  );
}

export function Field({ label, error, hint, style, ...rest }: TextInputProps & { label: string; error?: string | null; hint?: string }) {
  return (
    <View style={{ gap: 6 }}>
      <T v="label">{label}</T>
      <TextInput
        aria-label={label}
        placeholderTextColor={color.inkFaint}
        style={[styles.input, error ? { borderColor: color.coral } : null, style]}
        {...rest}
      />
      {error ? (
        <T v="small" style={{ color: color.coral }}>
          {error}
        </T>
      ) : hint ? (
        <T v="small" muted>
          {hint}
        </T>
      ) : null}
    </View>
  );
}

export function Segmented<K extends string>({ options, value, onChange, label }: { options: Array<[K, string]>; value: K; onChange: (k: K) => void; label: string }) {
  return (
    <View role="radiogroup" aria-label={label} style={styles.segmented}>
      {options.map(([k, text]) => {
        const on = k === value;
        return (
          <Pressable
            key={k}
            role="radio"
            aria-checked={on}
            onPress={() => onChange(k)}
            style={[styles.segment, on && styles.segmentOn]}
          >
            <Text style={[styles.segmentText, on && { color: color.ink, fontFamily: font.semibold }]}>{text}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function Notice({ tone = "info", title, children, action }: { tone?: "info" | "error" | "warn"; title: string; children?: ReactNode; action?: ReactNode }) {
  const bg = tone === "error" ? color.coralSoft : tone === "warn" ? color.marigoldSoft : color.jadeSoft;
  const bar = tone === "error" ? color.coral : tone === "warn" ? color.marigold : color.jade;
  return (
    <View role={tone === "error" ? "alert" : undefined} style={[styles.notice, { backgroundColor: bg, borderLeftColor: bar }]}>
      <T v="bodyStrong">{title}</T>
      {children ? (
        <T v="small" style={{ marginTop: 2 }}>
          {children}
        </T>
      ) : null}
      {action ? <View style={{ marginTop: space.sm, alignSelf: "flex-start" }}>{action}</View> : null}
    </View>
  );
}

export function Loading() {
  return (
    <View style={{ flex: 1, alignItems: "center", justifyContent: "center", padding: space.xxl }}>
      <ActivityIndicator color={color.jade} />
    </View>
  );
}

export const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: color.bg },
  screenInner: { flex: 1, width: "100%", maxWidth: 560, alignSelf: "center", gap: space.lg, paddingTop: space.lg },
  card: { backgroundColor: color.card, borderRadius: radius.lg, padding: space.lg, borderWidth: 1, borderColor: color.line },
  button: {
    minHeight: 50,
    borderRadius: radius.md,
    borderWidth: 1.5,
    paddingHorizontal: space.lg,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: space.sm,
  },
  buttonText: { fontFamily: font.semibold, fontSize: 16 },
  input: {
    minHeight: 50,
    borderWidth: 1.5,
    borderColor: color.line,
    borderRadius: radius.md,
    paddingHorizontal: space.md,
    backgroundColor: color.card,
    fontFamily: font.regular,
    fontSize: 17,
    color: color.ink,
  },
  segmented: { flexDirection: "row", backgroundColor: color.sunken, borderRadius: radius.md, padding: 4, gap: 4 },
  segment: { flex: 1, minHeight: 40, borderRadius: radius.sm, alignItems: "center", justifyContent: "center" },
  segmentOn: { backgroundColor: color.card, boxShadow: "0 1px 4px rgba(0,0,0,0.08)" },
  segmentText: { fontFamily: font.medium, fontSize: 15, color: color.inkSoft },
  notice: { borderRadius: radius.sm, borderLeftWidth: 4, padding: space.md },
});
