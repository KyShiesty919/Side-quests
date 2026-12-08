import { Link } from "expo-router";
import { useState } from "react";
import { Alert, ScrollView, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Btn, Field, s, Title } from "../../components/ui";
import { useApp } from "../../lib/store";
import { supabase } from "../../lib/supabase";
import { C, rankFor } from "../../lib/theme";

export default function Settings() {
  const { me, partner, hearts, refresh } = useApp();
  const [name, setName] = useState(me?.display_name ?? "");
  const [busy, setBusy] = useState<string | null>(null);

  const saveName = async () => {
    if (!me || !name.trim()) return;
    setBusy("name");
    const { error } = await supabase.from("profiles").update({ display_name: name.trim() }).eq("id", me.id);
    setBusy(null);
    if (error) Alert.alert("Couldn't save", error.message); else refresh();
  };

  const unpair = (block: boolean) =>
    Alert.alert(
      block ? `Unpair and block ${partner?.display_name}?` : `Unpair from ${partner?.display_name}?`,
      block ? "Open missions are closed and they can't pair with you again." : "Open missions between you are closed. You can pair again with a new code.",
      [
        { text: "Cancel", style: "cancel" },
        { text: block ? "Unpair & block" : "Unpair", style: "destructive", onPress: async () => {
          const { error } = await supabase.rpc("unpair", { block });
          if (error) Alert.alert("Couldn't unpair", error.message); else refresh();
        } },
      ],
    );

  const deleteAccount = () =>
    Alert.alert("Delete your account?", "This permanently deletes your account and every mission you sent or received. It can't be undone.", [
      { text: "Cancel", style: "cancel" },
      { text: "Delete forever", style: "destructive", onPress: async () => {
        setBusy("del");
        const { error } = await supabase.functions.invoke("delete-account");
        setBusy(null);
        if (error) return Alert.alert("Couldn't delete", "Please try again, or contact support.");
        await supabase.auth.signOut();
      } },
    ]);

  return (
    <SafeAreaView style={s.screen} edges={["top"]}>
      <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 60 }} keyboardShouldPersistTaps="handled">
        <Title>Settings</Title>

        <View style={{ backgroundColor: C.hud, borderRadius: 16, padding: 18, marginTop: 14 }}>
          <Text style={{ color: C.white, fontSize: 18, fontWeight: "800" }}>{me?.display_name}</Text>
          <Text style={{ color: "#C9CDE3", marginTop: 4 }}>
            <Text style={{ color: C.hot }}>♥</Text> {hearts} · {rankFor(hearts)} · paired with {partner?.display_name ?? "—"}
          </Text>
        </View>

        <Field label="Your name" value={name} onChangeText={setName} maxLength={30} />
        <Btn label="Save name" onPress={saveName} busy={busy === "name"} style={{ marginTop: 10 }} />

        <Text style={[s.label, { marginTop: 28 }]}>Partner</Text>
        <Btn label="Unpair" ghost onPress={() => unpair(false)} />
        <Btn label="Unpair and block" ghost onPress={() => unpair(true)} style={{ marginTop: 8 }} />

        <Text style={[s.label, { marginTop: 28 }]}>Account</Text>
        <Btn label="Sign out" ghost onPress={() => supabase.auth.signOut()} />
        <Btn label="Delete account" ghost busy={busy === "del"} onPress={deleteAccount} style={{ marginTop: 8, backgroundColor: "#7A1F3D" }} />

        <Link href="/privacy" style={{ color: C.mute, textAlign: "center", marginTop: 24, padding: 8 }}>Privacy policy</Link>
      </ScrollView>
    </SafeAreaView>
  );
}
