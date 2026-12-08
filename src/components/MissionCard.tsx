import * as Haptics from "expo-haptics";
import { useState } from "react";
import { Alert, StyleSheet, Text, View } from "react-native";
import { useApp } from "../lib/store";
import { C, CATEGORIES, Mission } from "../lib/theme";
import { Btn } from "./ui";

/** Game-style mission card. Shows the right actions for sender vs. recipient. */
export function MissionCard({ m, onDone, onClose }: { m: Mission; onDone?: (m: Mission) => void; onClose?: () => void }) {
  const { session, me, partner, setStatus, remove } = useApp();
  const [busy, setBusy] = useState<string | null>(null);
  const mine = m.from_id === session?.user.id; // I sent it
  const giver = mine ? me?.display_name : partner?.display_name ?? "Your ex-partner";
  const isNew = m.status === "open" && Date.now() - new Date(m.created_at).getTime() < 864e5;

  const act = async (key: string, fn: () => Promise<string | null>) => {
    setBusy(key);
    const err = await fn();
    setBusy(null);
    if (err) Alert.alert("Couldn't do that", err);
    return !err;
  };

  const complete = async () => {
    if (await act("done", () => setStatus(m.id, "done"))) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      onDone?.(m);
    }
  };

  return (
    <View style={st.card}>
      {(isNew || m.status === "active") && (
        <Text style={st.tag}>{m.status === "active" ? "IN PROGRESS" : "NEW QUEST"}</Text>
      )}
      <View style={st.head}>
        <View style={st.badge}><Text style={st.badgeT}>{(giver?.[0] ?? "?").toUpperCase()}</Text></View>
        <Text style={st.title} numberOfLines={2}>{CATEGORIES[m.category] ?? "💗"} {m.title.toUpperCase()}</Text>
      </View>
      <Text style={st.ap}>
        <Text style={{ color: C.pink }}>+{"♥".repeat(m.reward)}</Text>{" "}
        {mine ? `Sent to ${partner?.display_name ?? "your partner"}` : `${giver} will appreciate this`}
      </Text>
      {!!m.note && <Text style={st.note}>{m.note}</Text>}
      {!!m.place && <Text style={st.place}>📍 {m.place}</Text>}

      <View style={st.acts}>
        {!mine && m.status === "open" && <>
          <Btn label="Accept" busy={busy === "a"} onPress={() => act("a", () => setStatus(m.id, "active"))} />
          <Btn label="Pass" ghost busy={busy === "p"} onPress={() => act("p", () => setStatus(m.id, "declined"))} />
        </>}
        {!mine && m.status === "active" && <>
          <Btn label="Mission complete" busy={busy === "done"} onPress={complete} />
          <Btn label="Drop it" ghost busy={busy === "d"} onPress={() => act("d", () => setStatus(m.id, "open"))} />
        </>}
        {mine && m.status === "open" && (
          <Btn label="Cancel mission" ghost busy={busy === "x"} onPress={() =>
            Alert.alert("Cancel this mission?", m.title, [
              { text: "Keep it", style: "cancel" },
              { text: "Cancel it", style: "destructive", onPress: () => act("x", () => remove(m.id)).then(() => onClose?.()) },
            ])} />
        )}
        {onClose && <Btn label="Close" ghost onPress={onClose} />}
      </View>
    </View>
  );
}

const st = StyleSheet.create({
  card: { backgroundColor: C.hud, borderTopWidth: 3, borderTopColor: C.pink, borderRadius: 10, borderTopLeftRadius: 4, borderTopRightRadius: 4, padding: 16, shadowColor: "#000", shadowOpacity: 0.35, shadowRadius: 16, shadowOffset: { width: 0, height: 8 }, elevation: 10 },
  tag: { position: "absolute", right: 12, top: -11, backgroundColor: C.pink, color: C.hud, fontWeight: "900", fontSize: 11, paddingHorizontal: 8, paddingVertical: 2, borderRadius: 3, overflow: "hidden" },
  head: { flexDirection: "row", alignItems: "center", gap: 12 },
  badge: { width: 34, height: 34, borderRadius: 3, backgroundColor: C.pink, alignItems: "center", justifyContent: "center" },
  badgeT: { color: C.hud, fontWeight: "900", fontSize: 19 },
  title: { flex: 1, color: C.white, fontWeight: "900", fontSize: 20, letterSpacing: 0.3 },
  ap: { color: "#C9CDE3", fontSize: 14, marginTop: 8 },
  note: { color: C.white, fontSize: 15, marginTop: 4 },
  place: { color: "#AEB3CF", fontSize: 13, marginTop: 8, paddingTop: 8, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: "#ffffff33" },
  acts: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 14 },
});
