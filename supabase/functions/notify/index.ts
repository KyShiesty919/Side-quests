// Sends a push notification to the other person on a mission.
// Called by the app after it sends, accepts or completes a mission:
//   supabase.functions.invoke('notify', { body: { mission_id } })
// Written without template literals so it survives copy/paste into the Supabase editor.
import { createClient } from "npm:@supabase/supabase-js@2";

const url = Deno.env.get("SUPABASE_URL")!;
const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

function json(b: unknown, status = 200) {
  return new Response(JSON.stringify(b), { status: status, headers: { "Content-Type": "application/json" } });
}

Deno.serve(async (req) => {
  try {
    const auth = req.headers.get("Authorization") ?? "";
    // Act as the caller so RLS proves they're part of this mission.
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
      .from("profiles").select("id, display_name, push_token").in("id", [user.id, otherId]);
    const me = people?.find((p) => p.id === user.id);
    const other = people?.find((p) => p.id === otherId);
    if (!other?.push_token) return json({ sent: false });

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

    const r = await fetch("https://exp.host/--/api/v2/push/send", {
      method: "POST",
      headers: { "Content-Type": "application/json", "Accept": "application/json" },
      body: JSON.stringify({ to: other.push_token, sound: "default", title: title, body: text, data: { mission_id: missionId } }),
    });
    return json({ sent: r.ok });
  } catch (e) {
    return json({ error: String(e) }, 500);
  }
});
