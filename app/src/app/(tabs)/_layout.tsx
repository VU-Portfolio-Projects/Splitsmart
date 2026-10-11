import { Tabs } from "expo-router";
import Svg, { Circle, Path, Rect } from "react-native-svg";
import { color, font } from "@/lib/theme";

const icons = {
  groups: (c: string) => (
    <Svg width={24} height={24} viewBox="0 0 24 24" fill="none" stroke={c} strokeWidth={2}>
      <Circle cx={9} cy={8} r={3.5} />
      <Path d="M2.5 20c.8-3.6 3.3-5.5 6.5-5.5s5.7 1.9 6.5 5.5" strokeLinecap="round" />
      <Circle cx={17} cy={9} r={2.5} />
      <Path d="M17.5 14.5c2.2.3 3.6 2 4 4.5" strokeLinecap="round" />
    </Svg>
  ),
  summary: (c: string) => (
    <Svg width={24} height={24} viewBox="0 0 24 24" fill="none" stroke={c} strokeWidth={2}>
      <Rect x={3} y={12} width={4} height={8} rx={1} />
      <Rect x={10} y={7} width={4} height={13} rx={1} />
      <Rect x={17} y={3} width={4} height={17} rx={1} />
    </Svg>
  ),
  profile: (c: string) => (
    <Svg width={24} height={24} viewBox="0 0 24 24" fill="none" stroke={c} strokeWidth={2}>
      <Circle cx={12} cy={8} r={4} />
      <Path d="M4 21c1-4.2 4-6.5 8-6.5s7 2.3 8 6.5" strokeLinecap="round" />
    </Svg>
  ),
};

export default function TabsLayout() {
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: color.jade,
        tabBarInactiveTintColor: color.inkFaint,
        tabBarStyle: { backgroundColor: color.card, borderTopColor: color.line, height: 64, paddingBottom: 8, paddingTop: 6 },
        tabBarLabelStyle: { fontFamily: font.medium, fontSize: 12 },
        sceneStyle: { backgroundColor: color.bg },
      }}
    >
      <Tabs.Screen name="index" options={{ title: "Groups", tabBarIcon: ({ color: c }) => icons.groups(String(c)) }} />
      <Tabs.Screen name="summary" options={{ title: "This month", tabBarIcon: ({ color: c }) => icons.summary(String(c)) }} />
      <Tabs.Screen name="profile" options={{ title: "You", tabBarIcon: ({ color: c }) => icons.profile(String(c)) }} />
    </Tabs>
  );
}
