# Side Quests

Send your person on real-life missions. One partner long-presses a real map to drop a mission ("Bring me coffee", +2 ♥); the other gets a push notification, accepts it, completes it, and earns hearts and ranks.

**Stack:** Expo (SDK 58) + Expo Router + react-native-maps (Apple Maps on iOS, Google Maps on Android) + expo-location + expo-notifications, with Supabase for accounts, database, realtime and two edge functions.

## Two ways to run it
- **Web app (`web/`)**: free. Hosted on Vercel and added to the iPhone home screen. Live map (OpenStreetMap), GPS, pairing, missions and web push. No App Store needed.
- **Native app (`src/`)**: Expo / React Native, for an App Store release later. Same backend.

### Web app setup
1. Supabase SQL editor: run `supabase/migrations/0002_web_push.sql` (after 0001).
2. Redeploy `notify` and `delete-account` with the current code (they now accept calls from the browser).
3. Vercel → Add New → Project → import this repo → **Root Directory: `web`**, Framework Preset: Other → Deploy.
4. On each iPhone: open the Vercel link in Safari → Share → Add to Home Screen → open it from the icon.
5. Notifications (optional): run `npx web-push generate-vapid-keys`, put the public key in `VAPID_PUBLIC` in `web/app.js`, and add both as Supabase Edge Function secrets `VAPID_PUBLIC_KEY` and `VAPID_PRIVATE_KEY`. Never commit the private key.

## How it works
- **Accounts:** email + password (Supabase Auth). Every user gets a 6-character invite code.
- **Pairing:** either person enters the other's code. Pairs are 1:1; codes rotate after use. Unpair or unpair-and-block from Settings.
- **Missions:** stored with lat/lng. Only your partner can be the recipient (enforced in the database). Only the recipient can accept / pass / complete; only the sender can cancel. Live updates via Supabase Realtime.
- **Push:** the `notify` edge function sends an Expo push to the other person on every change.
- **Location:** used on-device only to center the map. Only pinned mission spots are saved.

## Project layout
```
src/app/            screens (Expo Router)
  sign-in.tsx       create account / sign in
  pair.tsx          invite code + enter partner's code
  (tabs)/index.tsx  live map, pins, mission card, "Mission passed"
  (tabs)/log.tsx    For me / Sent / Done
  (tabs)/settings.tsx  name, unpair, block, sign out, delete account
  new-mission.tsx   mission composer (presets, icon, reward, auto place name)
  privacy.tsx       in-app privacy summary
src/lib/            supabase client, app state + realtime, push, theme
supabase/migrations/0001_side_quests.sql   tables, RLS, pairing functions
supabase/functions/notify, delete-account  edge functions
docs/               privacy policy, App Store checklist
```

## Setup (about 30 minutes)
1. **Supabase:** create a free project at supabase.com.
   - SQL editor → run `supabase/migrations/0001_side_quests.sql`.
   - Install the Supabase CLI, then: `supabase link --project-ref <ref>` and
     `supabase functions deploy notify` and `supabase functions deploy delete-account`.
   - Auth → Providers → Email: keep enabled. For testing you can turn off "Confirm email".
2. **App config:** `cp .env.example .env` and fill in the URL + anon key.
3. **Install:** `npm install`
4. **Expo account:** `npx eas-cli@latest login`, then `npx eas-cli@latest init` (writes the real `projectId` into app.json, needed for push).
5. **Run on your phone:** maps, location and push need a development build, not Expo Go:
   `npx eas-cli@latest build --profile development --platform ios`, install it, then `npx expo start`.
6. **Android only:** put a Google Maps Android API key in `app.json` → `react-native-maps` plugin.

Test with two accounts on two phones (or one phone + a simulator; simulators can't receive push).

## Shipping
See [docs/app-store-checklist.md](docs/app-store-checklist.md).
