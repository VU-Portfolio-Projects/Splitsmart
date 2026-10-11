/**
 * SplitSmart's palette. Jade means money coming back to you, coral means you
 * owe; marigold is reserved for the one action that matters most, settling up.
 * Every balance also says "you owe" / "you're owed" in words, so colour is
 * never the only signal.
 */
export const color = {
  bg: "#EEF3F1",
  card: "#FFFFFF",
  sunken: "#E3EBE8",
  line: "#D3DEDA",
  ink: "#14201C",
  inkSoft: "#4D5E58",
  inkFaint: "#7A8B85",
  jade: "#0F6E5A",
  jadeDeep: "#0A4F41",
  jadeSoft: "#D5EEE6",
  coral: "#B23A26",
  coralSoft: "#F8DFD9",
  marigold: "#F5A524",
  marigoldDeep: "#8A5A00",
  marigoldSoft: "#FDEFD3",
  white: "#FFFFFF",
} as const;

export const font = {
  regular: "BricolageGrotesque_400Regular",
  medium: "BricolageGrotesque_500Medium",
  semibold: "BricolageGrotesque_600SemiBold",
  bold: "BricolageGrotesque_700Bold",
  heavy: "BricolageGrotesque_800ExtraBold",
} as const;

export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 } as const;
export const radius = { sm: 8, md: 14, lg: 22, pill: 999 } as const;

/** Stable avatar tints, picked from the name so a person always has the same colour. */
const AVATAR = ["#0F6E5A", "#5B4BB7", "#B4572E", "#1F6FA8", "#8A3F7E", "#4F7A28"];
export function avatarColor(name: string): string {
  let h = 0;
  for (const c of name) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return AVATAR[h % AVATAR.length]!;
}
