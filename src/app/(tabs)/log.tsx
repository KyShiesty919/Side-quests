import { useMemo, useState } from "react";
import { FlatList, Pressable, RefreshControl, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { MissionCard } from "../../components/MissionCard";
import { s, Title } from "../../components/ui";
import { useApp } from "../../lib/store";
import { C, CATEGORIES, Mission } from "../../lib/theme";

type Tab = "todo" | "sent" | "done";

export default function Log() {
  const { session, missions, refresh, partner } = useApp();
  const uid = session?.user.id;
  const [tab, setTab] = useState<Tab>("todo");
  const [open, setOpen] = useState<string | null>(null);
  const [pulling, setPulling] = useState(false);

  const lists = useMemo(() => ({
    todo: missions.filter((m) => m.to_id === uid && (m.status === "open" || m.status === "active")),
    sent: missions.filter((m) => m.from_id === uid && (m.status === "open" || m.status === "active")),
    done: missions.filter((m) => m.status === "done"),
  }), [missions, uid]);

  const fmt = (t: string | null) => t ? new Date(t).toLocaleDateString(undefined, { month: "short", day: "numeric" }) : "";
  const sub = (m: Mission) => {
    const who = m.to_id === uid ? "for you" : `for ${partner?.display_name ?? "them"}`;
    if (m.status === "done") return `${who} · passed ${fmt(m.done_at)}`;
    return `${who} · ${m.status === "active" ? "in progress" : "posted " + fmt(m.created_at)}`;
  };

  return (
    <SafeAreaView style={s.screen} edges={["top"]}>
      <View style={{ paddingHorizontal: 20, paddingTop: 10 }}>
        <Title>Quest log</Title>
        <View style={{ flexDirection: "row", gap: 6, marginTop: 12 }}>
          {([["todo", "For me"], ["sent", "Sent"], ["done", "Done"]] as [Tab, string][]).map(([k, l]) => (
            <Pressable key={k} onPress={() => setTab(k)}
              style={{ paddingHorizontal: 14, minHeight: 40, justifyContent: "center", borderRadius: 999, backgroundColor: tab === k ? C.hud : C.panel, borderWidth: 1, borderColor: tab === k ? C.hud : C.line }}>
              <Text style={{ fontWeight: "700", color: tab === k ? "#fff" : C.ink }}>{l} · {lists[k].length}</Text>
            </Pressable>
          ))}
        </View>
      </View>
      <FlatList
        data={lists[tab]}
        keyExtractor={(m) => m.id}
        contentContainerStyle={{ padding: 20, gap: 8 }}
        refreshControl={<RefreshControl refreshing={pulling} onRefresh={async () => { setPulling(true); await refresh(); setPulling(false); }} />}
        ListEmptyComponent={
          <Text style={[s.muted, { textAlign: "center", padding: 30 }]}>
            {tab === "todo" ? "No missions right now. Enjoy the peace while it lasts." : tab === "sent" ? "Long-press the map to send one." : "No missions passed yet."}
          </Text>
        }
        renderItem={({ item: m }) => open === m.id && m.status !== "done" ? (
          <MissionCard m={m} onClose={() => setOpen(null)} />
        ) : (
          <Pressable onPress={() => setOpen(m.id)}
            style={{ flexDirection: "row", alignItems: "center", gap: 12, padding: 12, borderRadius: 14, backgroundColor: C.panel, borderWidth: 1, borderColor: C.line }}>
            <View style={{ width: 44, height: 44, borderRadius: 10, backgroundColor: C.hud, alignItems: "center", justifyContent: "center" }}>
              <Text style={{ fontSize: 20 }}>{CATEGORIES[m.category] ?? "💗"}</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={{ fontWeight: "700", color: C.ink, fontSize: 16 }} numberOfLines={1}>{m.title}</Text>
              <Text style={{ color: C.mute, fontSize: 13 }} numberOfLines={1}>{m.place ? `${m.place} · ` : ""}{sub(m)}</Text>
            </View>
            <Text style={{ color: C.hot, fontWeight: "800" }}>+{m.reward} ♥</Text>
          </Pressable>
        )}
      />
    </SafeAreaView>
  );
}
