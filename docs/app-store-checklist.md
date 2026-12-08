# App Store checklist

## Already handled in the code
- [x] Location permission text (`NSLocationWhenInUseUsageDescription`), asks for when-in-use only, never background.
- [x] In-app **account deletion** (Settings → Delete account), required by Apple for any app with sign-up.
- [x] **Block / unpair** so people can cut off someone who misuses the app. Apple expects this for apps where users send each other content.
- [x] In-app privacy summary + full policy template (`docs/privacy-policy.md`).
- [x] Email/password sign-in only. No Google/Facebook login, so Sign in with Apple isn't required. If you add a third-party login later, add Sign in with Apple too.
- [x] Native maps, location, push and haptics, so it's clearly more than a wrapped website.
- [x] `ITSAppUsesNonExemptEncryption: false` (standard HTTPS only) to skip the export-compliance question.

## You need to do
- [ ] **Apple Developer Program**: enroll ($99/year). Enrolling as an individual puts your name on the store listing.
- [ ] **Name and branding:** pick a final name and check it's free on the App Store and with a trademark search. "SideQuest" is already a well-known VR app store brand, so consider something else. Use no GTA / Rockstar names, logos, fonts or look-alike art, and don't copy the viral app's "J" card branding.
- [ ] **App icon** 1024×1024 (replace `assets/icon.png`) and a splash screen.
- [ ] **Host the privacy policy** at a public URL (GitHub Pages works). Fill in the brackets and set `EXPO_PUBLIC_PRIVACY_URL`.
- [ ] **Support URL** or email (required in App Store Connect).
- [ ] **App Privacy "nutrition label"** in App Store Connect. Declare: Contact Info → Email; Identifiers → User ID; Location → Coarse/Precise (mission pins, linked to user, app functionality only); User Content → Other (mission text). Tracking: **No**.
- [ ] **Age rating** questionnaire (no objectionable content, user-to-user content between paired users).
- [ ] **Screenshots:** iPhone 6.9" and 6.5" sizes. Show the map with pins, a mission card, Mission Passed and pairing.
- [ ] **Review notes + demo accounts:** create two paired test accounts with sample missions and give the reviewer both logins. Explain: "Pair with a partner via invite code; long-press the map to send a mission."
- [ ] Turn **email confirmation back on** in Supabase and set up a custom SMTP sender (Supabase's built-in email is rate-limited).
- [ ] **Push on iOS:** `eas build` will offer to create the APNs key for you. Accept it.
- [ ] **Build and submit:** `npx eas-cli@latest build --platform ios --profile production` then `npx eas-cli@latest submit --platform ios`. Test through TestFlight with your partner first.

## Nice next steps
- "Arrived" alert when the player is near the pin (geofencing; needs background location and stricter review).
- Photo proof on completion, recurring missions, a "rewards shop" to spend hearts on.
- Android release on Google Play ($25 one-time).
