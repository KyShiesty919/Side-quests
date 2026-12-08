// Sends a notification to the other person on a mission: web push (home-screen web app)
// and/or Expo push (native app), whichever they have turned on.
// Also: { get_key: true } returns the public push key; { test: true } pushes to yourself.
// The push key pair is created automatically on first use and kept in public.app_secrets.
// Written without backticks so it survives copy/paste into the Supabase editor.
import { createClient } from "npm:@supabase/supabase-js@2";
import webpush from "npm:web-push@3.6.7";

const url = Deno.env.get("SUPABASE_URL")!;
const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const admin = createClient(url, serviceKey);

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
    // 404/410: that browser subscription is gone, forget it.
    if (code === 404 || code === 410) await admin.from("profiles").update({ web_push: null }).eq("id", person.id);
    return { ok: false, reason: "push service said " + (code ?? String(e)) };
  }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const auth = req.headers.get("Authorization") ?? "";
    // Act as the caller so the database rules prove they're part of this mission.
    const asUser = createClient(url, anonKey, { global: { headers: { Authorization: auth } } });
    const { data: { user } } = await asUser.auth.getUser();
    if (!user) return json({ error: "unauthorized" }, 401);

    const body = await req.json().catch(() => ({}));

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
    const hearts = "♥".repeat(m.reward);
    let title = name + " passed on a mission";
    let text = m.title;
    if (m.status === "open") {
      title = "New mission from " + name;
      text = m.title + " · +" + hearts;
    } else if (m.status === "active") {
      title = name + " accepted a mission";
    } else if (m.status === "done") {
      title = "Mission passed";
      text = name + " finished: " + m.title;
    }

    const web = await sendWeb(other, title, text, missionId);
    let expo = false;
    if (other.push_token) {
      const r = await fetch("https://exp.host/--/api/v2/push/send", {
        method: "POST",
        headers: { "Content-Type": "application/json", "Accept": "application/json" },
        body: JSON.stringify({ to: other.push_token, sound: "default", title: title, body: text, data: { mission_id: missionId } }),
      });
      expo = r.ok;
    }
    return json({ web: web.ok, reason: web.reason, expo: expo });
  } catch (e) {
    return json({ error: String(e) }, 500);
  }
});
