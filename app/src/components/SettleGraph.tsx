import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import { Animated, Easing, View, Platform } from "react-native";
import Svg, { Circle, Line, Path, Text as SvgText } from "react-native-svg";
import { firstName, initials, rupeesShort } from "@/lib/format";
import { avatarColor, color, font } from "@/lib/theme";
import { Segmented, T } from "./ui";

interface Person {
  id: string;
  name: string;
}
interface Edge {
  from: string;
  to: string;
  amountPaise: number;
}


/**
 * The group drawn as a circle of people with arrows for who pays whom.
 * "Before" shows everyone paying back whoever paid for them; "After" shows
 * SplitSmart's simplified plan. Switching cross-fades the two.
 */
export function SettleGraph({ people, before, after, size = 300 }: { people: Person[]; before: Edge[]; after: Edge[]; size?: number }) {
  const [mode, setMode] = useState<"before" | "after">("after");
  const fade = useRef(new Animated.Value(1)).current; // 1 = after visible

  useEffect(() => {
    Animated.timing(fade, { toValue: mode === "after" ? 1 : 0, duration: 420, easing: Easing.out(Easing.cubic), useNativeDriver: false }).start();
  }, [mode, fade]);

  const pos = useMemo(() => {
    const r = size / 2 - 64;
    const c = size / 2;
    return new Map(
      people.map((p, i) => {
        const a = -Math.PI / 2 + (i / people.length) * Math.PI * 2;
        return [p.id, { x: c + r * Math.cos(a), y: c + r * Math.sin(a) }];
      }),
    );
  }, [people, size]);

  const max = Math.max(1, ...before.map((e) => e.amountPaise), ...after.map((e) => e.amountPaise));
  const nodeR = 22;

  const edges = (list: Edge[], tone: string, marker: string) =>
    list.map((e, i) => {
      const a = pos.get(e.from);
      const b = pos.get(e.to);
      if (!a || !b) return null;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const len = Math.hypot(dx, dy) || 1;
      const ux = dx / len;
      const uy = dy / len;
      const x1 = a.x + ux * (nodeR + 2);
      const y1 = a.y + uy * (nodeR + 2);
      const x2 = b.x - ux * (nodeR + 12);
      const y2 = b.y - uy * (nodeR + 12);
      const w = 1.5 + (e.amountPaise / max) * 5;
      const head = 7 + w;
      // Arrowhead as a small triangle at the end (SVG markers are unreliable across native and web).
      const hx = x2 + ux * head * 0.6;
      const hy = y2 + uy * head * 0.6;
      const px = -uy * head * 0.55;
      const py = ux * head * 0.55;
      return (
        <Fragment key={`${marker}${i}`}>
          <Line x1={x1} y1={y1} x2={x2} y2={y2} stroke={tone} strokeWidth={w} strokeLinecap="round" />
          <Path d={`M${hx},${hy} L${x2 - ux * head * 0.4 + px},${y2 - uy * head * 0.4 + py} L${x2 - ux * head * 0.4 - px},${y2 - uy * head * 0.4 - py} Z`} fill={tone} />
        </Fragment>
      );
    });

  const describe = (list: Edge[]) =>
    list.map((e) => `${firstName(people.find((p) => p.id === e.from)?.name ?? "")} pays ${firstName(people.find((p) => p.id === e.to)?.name ?? "")} ${rupeesShort(e.amountPaise)}`).join(". ");

  return (
    <View style={{ gap: 12 }}>
      <Segmented
        label="Compare payments"
        value={mode}
        onChange={setMode}
        options={[
          ["before", `Before: ${before.length}`],
          ["after", `Simplified: ${after.length}`],
        ]}
      />
      <View
        accessible={Platform.OS !== "web"}
        role="img"
        aria-label={mode === "after" ? `Simplified plan, ${after.length} payments. ${describe(after)}` : `Without simplifying, ${before.length} payments.`}
        style={{ alignItems: "center" }}
      >
        <View style={{ width: size, height: size }}>
          {/* Each set of arrows sits in its own layer so it can cross-fade (react-native-svg groups can't animate on web). */}
          <Animated.View style={{ position: "absolute", inset: 0, opacity: fade.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }) }}>
            <Svg width={size} height={size}>
              {edges(before, color.inkFaint, "mb")}
            </Svg>
          </Animated.View>
          <Animated.View style={{ position: "absolute", inset: 0, opacity: fade }}>
            <Svg width={size} height={size}>
              {edges(after, color.jade, "ma")}
            </Svg>
          </Animated.View>
          <Svg width={size} height={size} style={{ position: "absolute" }}>
            {people.map((p) => {
              const at = pos.get(p.id)!;
              // Names sit outside the circle, away from the arrows.
              const ox = at.x - size / 2;
              const oy = at.y - size / 2;
              const ol = Math.hypot(ox, oy) || 1;
              const lx = at.x + (ox / ol) * (nodeR + 14);
              const ly = at.y + (oy / ol) * (nodeR + 14) + 4;
              return (
                <Fragment key={p.id}>
                  <Circle cx={at.x} cy={at.y} r={nodeR} fill={avatarColor(p.name)} stroke={color.card} strokeWidth={3} />
                  <SvgText x={at.x} y={at.y + 5} textAnchor="middle" fontSize={14} fontFamily={font.bold} fill={color.white}>
                    {initials(p.name)}
                  </SvgText>
                  <SvgText x={lx} y={ly} textAnchor={Math.abs(ox) < 8 ? "middle" : ox > 0 ? "start" : "end"} fontSize={12} fontFamily={font.medium} fill={color.inkSoft}>
                    {firstName(p.name)}
                  </SvgText>
                </Fragment>
              );
            })}
          </Svg>
        </View>
      </View>
      <T v="small" muted style={{ textAlign: "center" }}>
        {before.length > after.length
          ? `${before.length} payments become ${after.length}. Everyone ends up exactly even.`
          : after.length === 0
            ? "Everyone is even. Nothing to settle."
            : "This group is already as simple as it gets."}
      </T>
    </View>
  );
}
