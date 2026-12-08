import { router } from "expo-router";
import { Linking, ScrollView, Text } from "react-native";
import { Btn, s, Title } from "../components/ui";

const POLICY_URL = process.env.EXPO_PUBLIC_PRIVACY_URL ?? "";

// Short in-app summary. The full policy (docs/privacy-policy.md) must also be hosted at a public URL for App Store review.
export default function Privacy() {
  return (
    <ScrollView style={s.screen} contentContainerStyle={{ padding: 22, gap: 12 }}>
      <Title>Privacy</Title>
      <Text style={s.muted}>
        Side Quests stores your email, display name, the person you pair with, and the missions you send and receive,
        including the map location you pin to each mission.
      </Text>
      <Text style={s.muted}>
        Your live location is used only on your phone to center the map. It is never uploaded or shared. Only the spot
        you choose for a mission is saved, and only you and your partner can see it.
      </Text>
      <Text style={s.muted}>
        We use your push token to notify you about missions. We don't sell data, show ads or track you across apps.
        You can delete your account and all your missions any time from Settings.
      </Text>
      {!!POLICY_URL && <Btn label="Read full policy" onPress={() => Linking.openURL(POLICY_URL)} />}
      <Btn label="Close" ghost onPress={() => router.back()} />
    </ScrollView>
  );
}
