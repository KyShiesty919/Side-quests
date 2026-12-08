import { Tabs } from "expo-router";
import { ColorValue, Text } from "react-native";
import { C } from "../../lib/theme";

const icon = (glyph: string) => ({ color }: { color: ColorValue }) => (
  <Text style={{ fontSize: 20, color }}>{glyph}</Text>
);

export default function TabsLayout() {
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: C.hot,
        tabBarInactiveTintColor: "#9CA1BB",
        tabBarStyle: { backgroundColor: C.hud, borderTopColor: C.hud2 },
      }}
    >
      <Tabs.Screen name="index" options={{ title: "Map", tabBarIcon: icon("◉") }} />
      <Tabs.Screen name="log" options={{ title: "Quest log", tabBarIcon: icon("☰") }} />
      <Tabs.Screen name="settings" options={{ title: "Settings", tabBarIcon: icon("⚙") }} />
    </Tabs>
  );
}
