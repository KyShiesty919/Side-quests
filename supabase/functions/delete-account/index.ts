// Permanently deletes the caller's account (Apple requires in-app account deletion).
// Unpairs first, then deletes the auth user; profiles and missions cascade.
import { createClient } from "npm:@supabase/supabase-js@2";

const url = Deno.env.get("SUPABASE_URL")!;
const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

Deno.serve(async (req) => {
  const auth = req.headers.get("Authorization") ?? "";
  const asUser = createClient(url, anonKey, { global: { headers: { Authorization: auth } } });
  const { data: { user } } = await asUser.auth.getUser();
  if (!user) return new Response(JSON.stringify({ error: "unauthorized" }), { status: 401 });

  await asUser.rpc("unpair", { block: false });
  const admin = createClient(url, serviceKey);
  const { error } = await admin.auth.admin.deleteUser(user.id);
  return new Response(JSON.stringify(error ? { error: error.message } : { deleted: true }), {
    status: error ? 500 : 200,
    headers: { "Content-Type": "application/json" },
  });
});
