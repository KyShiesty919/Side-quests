import AsyncStorage from "@react-native-async-storage/async-storage";
import { createClient } from "@supabase/supabase-js";
import { AppState } from "react-native";

// Public by design: the database's row-level security rules are what protect the data.
// A .env file (see .env.example) overrides these.
const url = process.env.EXPO_PUBLIC_SUPABASE_URL || "https://ficuywzpvzttgekafrcg.supabase.co";
const anonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY || "sb_publishable_XNZDOUdsLQC6C_Rd1u0NxQ_kVlep0VA";

export const supabase = createClient(url, anonKey, {
  auth: {
    storage: AsyncStorage,
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false,
  },
});

// Refresh tokens only while the app is in the foreground.
AppState.addEventListener("change", (state) => {
  if (state === "active") supabase.auth.startAutoRefresh();
  else supabase.auth.stopAutoRefresh();
});
