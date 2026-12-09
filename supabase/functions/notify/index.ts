// Side Quests notifications (web push for the home-screen app, Expo push for the native app).
// - { mission_id }  : tell the other person about a mission change (needs a signed-in user)
// - { get_key }     : public push key for the browser
// - { test }        : push a test to yourself
// - { reminders, secret } : called every 15 min by pg_cron; nudges anyone with a mission
//                           from their partner that's been waiting 12+ hours
// Deploy with "Verify JWT" OFF: this function checks the signed-in user itself,
// and the reminder timer proves itself with a secret kept in public.app_secrets.
// Written without backticks so it survives copy/paste into the Supabase editor.
import { createClient } from "npm:@supabase/supabase-js@2";
import webpush from "npm:web-push@3.6.7";

const url = Deno.env.get("SUPABASE_URL")!;
const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const admin = createClient(url, serviceKey);
const HOURS = 12;

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

function json(b: unknown, status = 200) {
  return new Response(JSON.stringify(b), { status: status, headers: { ...cors, "Content-Type": "application/json" } });
}

let vapid: { publicKey: string; privateKey: string } | null = null;
async function getVapid() {
  if (vapid) return vapid;
  const { data } = await admin.from("app_secrets").select("value").eq("name", "vapid").maybeSingle();
  if (data?.value?.publicKey) {
    vapid = data.value;
  } else {
    const keys = webpush.generateVAPIDKeys();
    await admin.from("app_secrets").upsert({ name: "vapid", value: keys }, { onConflict: "name", ignoreDuplicates: true });
    const again = await admin.from("app_secrets").select("value").eq("name", "vapid").single();
    vapid = again.data?.value ?? keys;
  }
  webpush.setVapidDetails("mailto:sidequests@example.com", vapid!.publicKey, vapid!.privateKey);
  return vapid!;
}

// deno-lint-ignore no-explicit-any
async function sendWeb(person: any, title: string, text: string, missionId: string | null) {
  if (!person?.web_push) return { ok: false, reason: "notifications aren't turned on for that device" };
  await getVapid();
  try {
    await webpush.sendNotification(person.web_push, JSON.stringify({ title: title, body: text, mission_id: missionId }));
    return { ok: true, reason: "" };
  } catch (e) {
    const code = (e as { statusCode?: number }).statusCode;
    if (code === 404 || code === 410) await admin.from("profiles").update({ web_push: null }).eq("id", person.id);
    return { ok: false, reason: "push service said " + (code ?? String(e)) };
  }
}

// deno-lint-ignore no-explicit-any
async function sendReminders(body: any) {
  const { data: s } = await admin.from("app_secrets").select("value").eq("name", "cron").maybeSingle();
  if (!s?.value?.secret || body.secret !== s.value.secret) return json({ error: "forbidden" }, 403);

  const cutoff = Date.now() - HOURS * 3600 * 1000;
  const { data: list } = await admin.from("missions").select("*")
    .in("status", ["open", "active"]).lt("created_at", new Date(cutoff).toISOString()).limit(200);
  // Due when 12h have passed since it was sent, accepted, or last reminded (whichever is latest).
  const due = (list ?? []).filter((m) => {
    const last = Math.max(Date.parse(m.created_at), m.accepted_at ? Date.parse(m.accepted_at) : 0, m.reminded_at ? Date.parse(m.reminded_at) : 0);
    return last < cutoff;
  });
  if (!due.length) return json({ reminded: 0 });

  const ids = [...new Set(due.flatMap((m) => [m.from_id, m.to_id]))];
  const { data: people } = await admin.from("profiles").select("id, display_name, web_push").in("id", ids);
  let sent = 0;
  for (const m of due) {
    const to = people?.find((p) => p.id === m.to_id);
    const from = people?.find((p) => p.id === m.from_id);
    const who = from?.display_name ?? "your partner";
    const r = await sendWeb(to, "⏰ Reminder from " + who, m.title + " is still waiting · +" + "♥".repeat(m.reward), m.id);
    if (r.ok) sent++;
    await admin.from("missions").update({ reminded_at: new Date().toISOString() }).eq("id", m.id);
  }
  return json({ reminded: sent, due: due.length });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const body = await req.json().catch(() => ({}));
    if (body.reminders) return await sendReminders(body);

    const auth = req.headers.get("Authorization") ?? "";
    const asUser = createClient(url, anonKey, { global: { headers: { Authorization: auth } } });
    const { data: { user } } = await asUser.auth.getUser();
    if (!user) return json({ error: "unauthorized" }, 401);

    if (body.get_key) {
      const k = await getVapid();
      return json({ publicKey: k.publicKey });
    }
    if (body.test) {
      const { data: self } = await admin.from("profiles").select("id, web_push").eq("id", user.id).single();
      const r = await sendWeb(self, "Side Quests", "Notifications are working 💗", null);
      return json({ web: r.ok, reason: r.reason });
    }

    const missionId = body.mission_id;
    const { data: m } = await asUser.from("missions").select("*").eq("id", missionId).single();
    if (!m) return json({ error: "not found" }, 404);
    const otherId = user.id === m.from_id ? m.to_id : m.from_id;
    const { data: people } = await admin
      .from("profiles").select("id, display_name, push_token, web_push").in("id", [user.id, otherId]);
    const me = people?.find((p) => p.id === user.id);
    const other = people?.find((p) => p.id === otherId);
    if (!other) return json({ sent: false });

    const name = me?.display_name ?? "Your partner";
    let title = name + " passed on a mission";
    let text = m.title;
    if (m.status === "open") { title = "New mission from " + name; text = m.title + " · +" + "♥".repeat(m.reward); }
    else if (m.status === "active") { title = name + " accepted a mission"; }
    else if (m.status === "done") { title = "Mission passed"; text = name + " finished: " + m.title; }

    const web = await sendWeb(other, title, text, missionId);
    return json({ web: web.ok, reason: web.reason });
  } catch (e) {
    return json({ error: String(e) }, 500);
  }
});
