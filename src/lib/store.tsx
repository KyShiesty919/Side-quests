import type { Session } from "@supabase/supabase-js";
import { createContext, ReactNode, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { notify, registerPush } from "./push";
import { supabase } from "./supabase";
import type { Mission, MissionStatus, Profile } from "./theme";

type NewMission = Pick<Mission, "title" | "note" | "place" | "category" | "reward" | "lat" | "lng">;

type Ctx = {
  ready: boolean;
  session: Session | null;
  me: Profile | null;
  partner: Profile | null;
  missions: Mission[];
  hearts: number;
  refresh: () => Promise<void>;
  send: (m: NewMission) => Promise<string | null>;
  setStatus: (id: string, status: MissionStatus) => Promise<string | null>;
  remove: (id: string) => Promise<string | null>;
};

const AppCtx = createContext<Ctx>(null as unknown as Ctx);
export const useApp = () => useContext(AppCtx);

export function AppProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [session, setSession] = useState<Session | null>(null);
  const [me, setMe] = useState<Profile | null>(null);
  const [partner, setPartner] = useState<Profile | null>(null);
  const [missions, setMissions] = useState<Mission[]>([]);
  const uid = session?.user.id;

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      if (!data.session) setReady(true);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => sub.subscription.unsubscribe();
  }, []);

  const refresh = useCallback(async () => {
    if (!uid) {
      setMe(null); setPartner(null); setMissions([]);
      return;
    }
    const { data: profiles } = await supabase.from("profiles").select("*");
    const mine = (profiles ?? []).find((p) => p.id === uid) ?? null;
    setMe(mine);
    setPartner((profiles ?? []).find((p) => p.id === mine?.partner_id) ?? null);
    const { data: ms } = await supabase
      .from("missions").select("*").order("created_at", { ascending: false }).limit(300);
    setMissions(ms ?? []);
  }, [uid]);

  useEffect(() => {
    if (!uid) { refresh().then(() => setReady(true)); return; }
    refresh().then(() => setReady(true));
    registerPush(uid);
    // Live updates: any change to my missions or my pairing reloads state.
    const ch = supabase
      .channel(`me-${uid}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "missions", filter: `to_id=eq.${uid}` }, refresh)
      .on("postgres_changes", { event: "*", schema: "public", table: "missions", filter: `from_id=eq.${uid}` }, refresh)
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "profiles", filter: `id=eq.${uid}` }, refresh)
      .subscribe();
    return () => { supabase.removeChannel(ch); };
  }, [uid, refresh]);

  const send = useCallback(async (m: NewMission) => {
    if (!uid || !me?.partner_id) return "Pair with someone first.";
    const { data, error } = await supabase
      .from("missions").insert({ ...m, from_id: uid, to_id: me.partner_id }).select().single();
    if (error) return error.message;
    setMissions((x) => [data, ...x]);
    notify(data.id);
    return null;
  }, [uid, me?.partner_id]);

  const setStatus = useCallback(async (id: string, status: MissionStatus) => {
    const { data, error } = await supabase.from("missions").update({ status }).eq("id", id).select().single();
    if (error) return error.message;
    setMissions((x) => x.map((m) => (m.id === id ? data : m)));
    notify(id);
    return null;
  }, []);

  const remove = useCallback(async (id: string) => {
    const { error } = await supabase.from("missions").delete().eq("id", id);
    if (error) return error.message;
    setMissions((x) => x.filter((m) => m.id !== id));
    return null;
  }, []);

  const hearts = useMemo(
    () => missions.filter((m) => m.to_id === uid && m.status === "done").reduce((a, m) => a + m.reward, 0),
    [missions, uid],
  );

  return (
    <AppCtx.Provider value={{ ready, session, me, partner, missions, hearts, refresh, send, setStatus, remove }}>
      {children}
    </AppCtx.Provider>
  );
}
