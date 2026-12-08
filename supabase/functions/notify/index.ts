// Sends a push notification to the other person on a mission.
// Called by the app after it sends, accepts or completes a mission:
//   supabase.functions.invoke('notify', { body: { mission_id } })
import { createClient } from "npm:@supabase/supabase-js@2";

const url = Deno.env.get("SUPABASE_URL")!;
const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

Deno.serve(async (req) => {
  try {
    const auth = req.headers.get("Authorization") ?? "";
    // Act as the caller so RLS proves they're part of this mission.
    const asUser = createClient(url, anonKey, { global: { headers: { Authorization: auth } } });
    const { data: { user } } = await asUser.auth.getUser();
    if (!user) return json({ error: "unauthorized" }, 401);

    const { mission_id } = await req.json();
    const { data: m } = await asUser.from("missions").select("*").eq("id", mission_id).single();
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
    const msg =
      m.status === "open" ? { title: `New mission from ${name}`, body: `${m.title} · +${hearts}` } :
      m.status === "active" ? { title: `${name} accepted a mission`, body: m.title } :
      m.status === "done" ? { title: "Mission passed", body: `${name} finished “${m.title}”` } :
      { title: `${name} passed on a mission`, body: m.title };

    const r = await fetch("https://exp.host/--/api/v2/push/send", {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({ to: other.push_token, sound: "default", ...msg, data: { mission_id } }),
    });
    return json({ sent: r.ok });
  } catch (e) {
    return json({ error: String(e) }, 500);
  }
});

const json = (b: unknown, status = 200) =>
  new Response(JSON.stringify(b), { status, headers: { "Content-Type": "application/json" } });
