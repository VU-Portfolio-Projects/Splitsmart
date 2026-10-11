import {
  BricolageGrotesque_400Regular,
  BricolageGrotesque_500Medium,
  BricolageGrotesque_600SemiBold,
  BricolageGrotesque_700Bold,
  BricolageGrotesque_800ExtraBold,
  useFonts,
} from "@expo-google-fonts/bricolage-grotesque";
import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { Loading } from "@/components/ui";
import { SessionProvider, useSession } from "@/lib/session";
import { color, font } from "@/lib/theme";
import SignIn from "@/components/SignIn";

function Root() {
  const { user, ready } = useSession();
  if (!ready) return <Loading />;
  if (!user) return <SignIn />;
  return (
    <Stack
      screenOptions={{
        headerStyle: { backgroundColor: color.bg },
        headerShadowVisible: false,
        headerTitleStyle: { fontFamily: font.semibold, fontSize: 17, color: color.ink },
        headerTintColor: color.jade,
        contentStyle: { backgroundColor: color.bg },
        headerBackTitle: "Back",
      }}
    >
      <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
      <Stack.Screen name="group/[id]/index" options={{ title: "" }} />
      <Stack.Screen name="group/[id]/add" options={{ title: "Add an expense", presentation: "modal" }} />
      <Stack.Screen name="group/[id]/settle" options={{ title: "Settle up" }} />
      <Stack.Screen name="group/new" options={{ title: "New group", presentation: "modal" }} />
    </Stack>
  );
}

export default function Layout() {
  const [loaded] = useFonts({
    BricolageGrotesque_400Regular,
    BricolageGrotesque_500Medium,
    BricolageGrotesque_600SemiBold,
    BricolageGrotesque_700Bold,
    BricolageGrotesque_800ExtraBold,
  });
  if (!loaded) return null;
  return (
    <SafeAreaProvider>
      <SessionProvider>
        <StatusBar style="dark" />
        <Root />
      </SessionProvider>
    </SafeAreaProvider>
  );
}
