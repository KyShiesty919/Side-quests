import * as Location from "expo-location";
import { router } from "expo-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { Animated, Linking, Pressable, StyleSheet, Text, View } from "react-native";
import MapView, { Marker, Region } from "react-native-maps";
import { SafeAreaView } from "react-native-safe-area-context";
import { MissionCard } from "../../components/MissionCard";
import { useApp } from "../../lib/store";
import { C, CATEGORIES, Mission, rankFor } from "../../lib/theme";

export default function MapScreen() {
  const { session, missions, hearts, partner } = useApp();
  const uid = session?.user.id;
  const map = useRef<MapView>(null);
  const [perm, setPerm] = useState<"unknown" | "granted" | "denied">("unknown");
  const [here, setHere] = useState<{ latitude: number; longitude: number } | null>(null);
  const [selId, setSelId] = useState<string | null>(null);
  const [passed, setPassed] = useState<Mission | null>(null);
  const pop = useRef(new Animated.Value(0)).current;

  // Only missions still in play show on the map.
  const live = useMemo(() => missions.filter((m) => m.status === "open" || m.status === "active"), [missions]);
  const sel = live.find((m) => m.id === selId) ?? null;

  useEffect(() => {
    (async () => {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== "granted") return setPerm("denied");
      setPerm("granted");
      const last = await Location.getLastKnownPositionAsync();
      if (last) setHere(last.coords);
      const cur = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      setHere(cur.coords);
    })();
  }, []);

  useEffect(() => {
    if (here) map.current?.animateToRegion({ ...here, latitudeDelta: 0.03, longitudeDelta: 0.03 }, 500);
  }, [here == null]); // eslint-disable-line react-hooks/exhaustive-deps

  const newAt = (lat: number, lng: number) =>
    router.push({ pathname: "/new-mission", params: { lat: String(lat), lng: String(lng) } });

  const celebrate = (m: Mission) => {
    setSelId(null);
    setPassed(m);
    pop.setValue(0);
    Animated.spring(pop, { toValue: 1, useNativeDriver: true, friction: 5 }).start();
    setTimeout(() => setPassed(null), 2600);
  };

  const fallback: Region = { latitude: 35.99, longitude: -79.0, latitudeDelta: 0.5, longitudeDelta: 0.5 };

  return (
    <View style={{ flex: 1, backgroundColor: C.hud }}>
      <MapView
        ref={map}
        style={StyleSheet.absoluteFill}
        initialRegion={here ? { ...here, latitudeDelta: 0.03, longitudeDelta: 0.03 } : fallback}
        showsUserLocation={perm === "granted"}
        showsMyLocationButton
        onLongPress={(e) => newAt(e.nativeEvent.coordinate.latitude, e.nativeEvent.coordinate.longitude)}
        onPress={() => setSelId(null)}
      >
        {live.map((m) => (
          <Marker
            key={m.id}
            coordinate={{ latitude: m.lat, longitude: m.lng }}
            onPress={(e) => { e.stopPropagation(); setSelId(m.id); }}
            tracksViewChanges={false}
          >
            <View style={[st.pin, m.id === selId && st.pinSel, m.from_id === uid && st.pinMine]}>
              <Text style={{ fontSize: 18 }}>{CATEGORIES[m.category] ?? "💗"}</Text>
              <View style={st.heart}><Text style={st.heartT}>{m.reward}</Text></View>
            </View>
          </Marker>
        ))}
      </MapView>

      <SafeAreaView edges={["top"]} pointerEvents="box-none">
        <View style={st.top} pointerEvents="box-none">
          <View style={st.chip}><Text style={st.chipT}><Text style={{ color: C.hot }}>♥</Text> {hearts}</Text></View>
          <View style={st.chip}><Text style={st.chipT}>{rankFor(hearts)}</Text></View>
        </View>
        {perm === "denied" && (
          <Pressable style={st.banner} onPress={() => Linking.openSettings()}>
            <Text style={{ color: C.white }}>Location is off. Tap to allow it in Settings so the map can center on you.</Text>
          </Pressable>
        )}
      </SafeAreaView>

      <View style={st.bottom} pointerEvents="box-none">
        {sel ? (
          <MissionCard m={sel} onDone={celebrate} onClose={() => setSelId(null)} />
        ) : (
          <View style={st.hintRow} pointerEvents="box-none">
            <Text style={st.hint}>Long-press the map to drop a mission for {partner?.display_name ?? "your partner"}</Text>
            <Pressable
              style={st.fab}
              accessibilityLabel="New mission at my location"
              onPress={() => here ? newAt(here.latitude, here.longitude) : newAt(fallback.latitude, fallback.longitude)}
            >
              <Text style={{ color: C.hud, fontSize: 30, fontWeight: "900", marginTop: -2 }}>+</Text>
            </Pressable>
          </View>
        )}
      </View>

      {passed && (
        <Pressable style={st.win} onPress={() => setPassed(null)}>
          <Animated.View style={{ alignItems: "center", transform: [{ scale: pop.interpolate({ inputRange: [0, 1], outputRange: [0.6, 1] }) }], opacity: pop }}>
            <Text style={st.winBig}>MISSION{"\n"}PASSED</Text>
            <Text style={st.winT}>+{"♥".repeat(passed.reward)} {partner?.display_name ?? ""} appreciated this</Text>
          </Animated.View>
        </Pressable>
      )}
    </View>
  );
}

const st = StyleSheet.create({
  top: { flexDirection: "row", gap: 8, paddingHorizontal: 14, paddingTop: 6 },
  chip: { backgroundColor: C.hud, borderRadius: 999, paddingHorizontal: 14, paddingVertical: 9 },
  chipT: { color: C.white, fontWeight: "800" },
  banner: { margin: 14, backgroundColor: C.hud, padding: 12, borderRadius: 12 },
  bottom: { position: "absolute", left: 14, right: 14, bottom: 16 },
  hintRow: { flexDirection: "row", alignItems: "flex-end", gap: 10 },
  hint: { flex: 1, backgroundColor: "#23263AE6", color: C.white, padding: 12, borderRadius: 12, fontSize: 14, overflow: "hidden" },
  fab: { width: 60, height: 60, borderRadius: 30, backgroundColor: C.pink, alignItems: "center", justifyContent: "center", elevation: 6, shadowColor: "#000", shadowOpacity: 0.3, shadowRadius: 8, shadowOffset: { width: 0, height: 4 } },
  pin: { width: 42, height: 42, borderRadius: 21, backgroundColor: C.hud, borderWidth: 3, borderColor: C.pink, alignItems: "center", justifyContent: "center" },
  pinSel: { borderColor: C.hot, transform: [{ scale: 1.2 }] },
  pinMine: { backgroundColor: "#4A4F70" },
  heart: { position: "absolute", top: -6, right: -6, backgroundColor: C.hot, borderRadius: 9, minWidth: 18, height: 18, alignItems: "center", justifyContent: "center", paddingHorizontal: 4 },
  heartT: { color: "#fff", fontSize: 11, fontWeight: "900" },
  win: { ...StyleSheet.absoluteFill, backgroundColor: "#0A0C1CCC", alignItems: "center", justifyContent: "center", padding: 20 },
  winBig: { color: C.pink, fontSize: 64, fontWeight: "900", textAlign: "center", lineHeight: 64 },
  winT: { color: "#fff", fontSize: 18, marginTop: 14, textAlign: "center" },
});
