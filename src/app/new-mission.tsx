import * as Location from "expo-location";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import MapView, { Marker } from "react-native-maps";
import { Btn, Field, s, Title } from "../components/ui";
import { useApp } from "../lib/store";
import { C, CATEGORIES, PRESETS } from "../lib/theme";

export default function NewMission() {
  const p = useLocalSearchParams<{ lat: string; lng: string }>();
  const lat = Number(p.lat), lng = Number(p.lng);
  const { send, partner } = useApp();
  const [title, setTitle] = useState("");
  const [note, setNote] = useState("");
  const [place, setPlace] = useState("");
  const [category, setCategory] = useState("heart");
  const [reward, setReward] = useState(2);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  // Fill in a readable place name for the pin.
  useEffect(() => {
    Location.reverseGeocodeAsync({ latitude: lat, longitude: lng })
      .then(([a]) => {
        if (!a) return;
        const label = a.name && a.street && a.name !== a.street
          ? `${a.name}, ${a.street}` : [a.streetNumber, a.street].filter(Boolean).join(" ") || a.name || a.city;
        if (label) setPlace((cur) => cur || label);
      })
      .catch(() => {});
  }, [lat, lng]);

  const submit = async () => {
    if (!title.trim()) return setMsg("Give the mission a name.");
    setBusy(true); setMsg(null);
    const err = await send({ title: title.trim(), note: note.trim() || null, place: place.trim() || null, category, reward, lat, lng });
    setBusy(false);
    if (err) return setMsg(err);
    router.back();
  };

  return (
    <KeyboardAvoidingView style={s.screen} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
        <Title>New mission</Title>
        <Text style={s.muted}>For {partner?.display_name ?? "your partner"}</Text>

        <View style={st.preview}>
          <MapView style={StyleSheet.absoluteFill} pointerEvents="none"
            initialRegion={{ latitude: lat, longitude: lng, latitudeDelta: 0.006, longitudeDelta: 0.006 }}>
            <Marker coordinate={{ latitude: lat, longitude: lng }} pinColor={C.hot} />
          </MapView>
        </View>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingVertical: 12 }}>
          {PRESETS.map((x) => (
            <Pressable key={x.title} style={st.preset}
              onPress={() => { setTitle(x.title); setCategory(x.category); setReward(x.reward); if (x.note) setNote(x.note); }}>
              <Text style={{ fontWeight: "600", color: C.ink }}>{CATEGORIES[x.category]} {x.title}</Text>
            </Pressable>
          ))}
        </ScrollView>

        <Field label="Mission" value={title} onChangeText={setTitle} maxLength={60} placeholder="Bring me coffee" />
        <Field label="Briefing" value={note} onChangeText={setNote} maxLength={200} multiline placeholder="Iced americano please. I'm so sleepy" />
        <Field label="Location" value={place} onChangeText={setPlace} maxLength={120} placeholder="Where exactly?" />

        <Text style={[s.label, { marginTop: 16 }]}>Icon</Text>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
          {Object.entries(CATEGORIES).map(([k, g]) => (
            <Pressable key={k} onPress={() => setCategory(k)} accessibilityLabel={k}
              style={[st.cat, category === k && { borderColor: C.hot }]}>
              <Text style={{ fontSize: 22 }}>{g}</Text>
            </Pressable>
          ))}
        </View>

        <Text style={[s.label, { marginTop: 16 }]}>Reward</Text>
        <View style={{ flexDirection: "row", gap: 4 }}>
          {[1, 2, 3, 4, 5].map((i) => (
            <Pressable key={i} onPress={() => setReward(i)} accessibilityLabel={`${i} hearts`} style={{ padding: 6 }}>
              <Text style={{ fontSize: 30, color: i <= reward ? C.hot : C.line }}>♥</Text>
            </Pressable>
          ))}
        </View>

        {msg && <Text style={s.err}>{msg}</Text>}
        <View style={{ flexDirection: "row", gap: 10, marginTop: 20 }}>
          <Btn label="Cancel" ghost onPress={() => router.back()} style={{ flex: 1 }} />
          <Btn label="Send mission" onPress={submit} busy={busy} style={{ flex: 2 }} />
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const st = StyleSheet.create({
  preview: { height: 150, borderRadius: 14, overflow: "hidden", marginTop: 14, backgroundColor: C.line },
  preset: { paddingHorizontal: 14, paddingVertical: 10, borderRadius: 999, backgroundColor: C.panel, borderWidth: 1, borderColor: C.line },
  cat: { width: 50, height: 50, borderRadius: 12, backgroundColor: C.hud, alignItems: "center", justifyContent: "center", borderWidth: 2, borderColor: "transparent" },
});
