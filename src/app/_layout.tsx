import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { ActivityIndicator, View } from "react-native";
import { AppProvider, useApp } from "../lib/store";
import { C } from "../lib/theme";

function Gate() {
  const { ready, session, me } = useApp();
  if (!ready) {
    return <View style={{ flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: C.hud }}><ActivityIndicator color={C.pink} /></View>;
  }
  const signedIn = !!session;
  const paired = !!me?.partner_id;
  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Protected guard={!signedIn}>
        <Stack.Screen name="sign-in" />
      </Stack.Protected>
      <Stack.Protected guard={signedIn && !paired}>
        <Stack.Screen name="pair" />
      </Stack.Protected>
      <Stack.Protected guard={signedIn && paired}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="new-mission" options={{ presentation: "modal" }} />
      </Stack.Protected>
      <Stack.Screen name="privacy" options={{ presentation: "modal" }} />
    </Stack>
  );
}

export default function Root() {
  return (
    <AppProvider>
      <StatusBar style="dark" />
      <Gate />
    </AppProvider>
  );
}
