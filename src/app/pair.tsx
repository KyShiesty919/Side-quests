import * as Clipboard from "expo-clipboard";
import { useState } from "react";
import { Pressable, ScrollView, Share, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Btn, Field, s, Title } from "../components/ui";
import { useApp } from "../lib/store";
import { supabase } from "../lib/supabase";
import { C } from "../lib/theme";

export default function Pair() {
  const { me, refresh } = useApp();
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const pair = async () => {
    setBusy(true); setMsg(null);
    const { error } = await supabase.rpc("pair_with", { code });
    setBusy(false);
    if (error) return setMsg(error.message);
    await refresh();
  };

  const share = () =>
    Share.share({ message: `Add me on Side Quests so we can send each other missions 💗 My code: ${me?.invite_code}` });

  return (
    <SafeAreaView style={s.screen}>
      <ScrollView contentContainerStyle={{ padding: 22 }} keyboardShouldPersistTaps="handled">
        <Title>Find your player 2</Title>
        <Text style={[s.muted, { marginTop: 8 }]}>
          Missions go to one person. Share your code with them, or enter theirs. Either one works.
        </Text>

        <View style={{ backgroundColor: C.hud, borderRadius: 16, padding: 20, marginTop: 22, alignItems: "center" }}>
          <Text style={{ color: "#C9CDE3", fontWeight: "700" }}>YOUR CODE</Text>
          <Pressable onPress={async () => { await Clipboard.setStringAsync(me?.invite_code ?? ""); setCopied(true); }}>
            <Text selectable style={{ color: C.pink, fontSize: 46, fontWeight: "900", letterSpacing: 8, marginVertical: 8 }}>
              {me?.invite_code ?? "······"}
            </Text>
          </Pressable>
          <Text style={{ color: "#AEB3CF", fontSize: 13 }}>{copied ? "Copied" : "Tap to copy"}</Text>
          <Btn label="Share code" onPress={share} style={{ marginTop: 14, alignSelf: "stretch" }} />
        </View>

        <Field label="Got their code?" value={code} onChangeText={(t) => setCode(t.toUpperCase())}
          autoCapitalize="characters" autoCorrect={false} maxLength={6} placeholder="ABC123" />
        {msg && <Text style={s.err}>{msg}</Text>}
        <Btn label="Pair up" onPress={pair} busy={busy} style={{ marginTop: 14 }} />
        <Text style={[s.muted, { marginTop: 18, fontSize: 13 }]}>
          Waiting on them? This screen moves on by itself once they enter your code.
        </Text>
        <Pressable onPress={() => supabase.auth.signOut()} style={{ padding: 16, alignItems: "center" }}>
          <Text style={{ color: C.mute, fontWeight: "600" }}>Sign out</Text>
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}
