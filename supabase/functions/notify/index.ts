// Sends a notification to the other person on a mission: web push (browser app)
// and/or Expo push (native app), whichever they have turned on.
// Written without backticks so it survives copy/paste into the Supabase editor.
import { createClient } from "npm:@supabase/supabase-js@2";
import webpush from "npm:web-push@3.6.7";

const url = Deno.env.get("SUPABASE_URL")!;
const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const vapidPublic = Deno.env.get("VAPID_PUBLIC_KEY") ?? "";
const vapidPrivate = Deno.env.get("VAPID_PRIVATE_KEY") ?? "";
if (vapidPublic && vapidPrivate) {
  webpush.setVapidDetails("mailto:sidequests@example.com", vapidPublic, vapidPrivate);
}

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

function json(b: unknown, status = 200) {
  return new Response(JSON.stringify(b), { status: status, headers: { ...cors, "Content-Type": "application/json" } });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const auth = req.headers.get("Authorization") ?? "";
    // Act as the caller so the database rules prove they're part of this mission.
    const asUser = createClient(url, anonKey, { global: { headers: { Authorization: auth } } });
    const { data: { user } } = await asUser.auth.getUser();
    if (!user) return json({ error: "unauthorized" }, 401);

    const body = await req.json();
    const missionId = body.mission_id;
    const { data: m } = await asUser.from("missions").select("*").eq("id", missionId).single();
    if (!m) return json({ error: "not found" }, 404);

    const admin = createClient(url, serviceKey);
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

    const result = { web: false, expo: false };

    if (other.web_push && vapidPublic && vapidPrivate) {
      try {
        await webpush.sendNotification(other.web_push, JSON.stringify({ title: title, body: text, mission_id: missionId }));
        result.web = true;
      } catch (e) {
        // 404/410 means the browser subscription is gone: forget it.
        const code = (e as { statusCode?: number }).statusCode;
        if (code === 404 || code === 410) await admin.from("profiles").update({ web_push: null }).eq("id", other.id);
      }
    }

    if (other.push_token) {
      const r = await fetch("https://exp.host/--/api/v2/push/send", {
        method: "POST",
        headers: { "Content-Type": "application/json", "Accept": "application/json" },
        body: JSON.stringify({ to: other.push_token, sound: "default", title: title, body: text, data: { mission_id: missionId } }),
      });
      result.expo = r.ok;
    }

    return json(result);
  } catch (e) {
    return json({ error: String(e) }, 500);
  }
});
