import { Link } from "expo-router";
import { useState } from "react";
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Btn, Field, s } from "../components/ui";
import { supabase } from "../lib/supabase";
import { C } from "../lib/theme";

export default function SignIn() {
  const [mode, setMode] = useState<"in" | "up">("up");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [pw, setPw] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  const go = async () => {
    setMsg(null);
    if (!email.includes("@") || pw.length < 8) return setMsg("Enter an email and a password of 8+ characters.");
    if (mode === "up" && !name.trim()) return setMsg("What should your partner see as your name?");
    setBusy(true);
    const { data, error } = mode === "up"
      ? await supabase.auth.signUp({ email: email.trim(), password: pw, options: { data: { display_name: name.trim() } } })
      : await supabase.auth.signInWithPassword({ email: email.trim(), password: pw });
    setBusy(false);
    if (error) return setMsg(error.message);
    if (mode === "up" && !data.session) setMsg("Check your email to confirm your account, then sign in.");
  };

  return (
    <SafeAreaView style={[s.screen, { backgroundColor: C.hud }]}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <ScrollView contentContainerStyle={{ padding: 24, paddingTop: 48 }} keyboardShouldPersistTaps="handled">
          <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
            <View style={{ width: 44, height: 44, borderRadius: 10, backgroundColor: C.hot, alignItems: "center", justifyContent: "center" }}>
              <Text style={{ color: "#fff", fontSize: 24 }}>♥</Text>
            </View>
            <Text style={{ color: C.white, fontSize: 36, fontWeight: "900" }}>SIDE QUESTS</Text>
          </View>
          <Text style={{ color: "#C9CDE3", fontSize: 17, marginTop: 12, lineHeight: 24 }}>
            Send your person on real-life missions. Drop a pin, set the reward, watch the hearts roll in.
          </Text>

          <View style={{ backgroundColor: C.bg, borderRadius: 16, padding: 18, marginTop: 28 }}>
            {mode === "up" && <Field label="Your name" value={name} onChangeText={setName} placeholder="Kyle" maxLength={30} />}
            <Field label="Email" value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" autoComplete="email" />
            <Field label="Password" value={pw} onChangeText={setPw} secureTextEntry autoComplete={mode === "up" ? "new-password" : "password"} />
            {msg && <Text style={s.err}>{msg}</Text>}
            <Btn label={mode === "up" ? "Create account" : "Sign in"} onPress={go} busy={busy} style={{ marginTop: 18 }} />
            <Pressable onPress={() => { setMode(mode === "up" ? "in" : "up"); setMsg(null); }} style={{ padding: 14, alignItems: "center" }}>
              <Text style={{ color: C.hud, fontWeight: "700" }}>
                {mode === "up" ? "Already have an account? Sign in" : "New here? Create an account"}
              </Text>
            </Pressable>
          </View>
          <Link href="/privacy" style={{ color: "#AEB3CF", textAlign: "center", marginTop: 18, padding: 8 }}>Privacy policy</Link>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
