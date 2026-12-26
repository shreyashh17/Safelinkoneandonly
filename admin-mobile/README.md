# SafeLink Admin — separate Android app

This is a separate Expo/React Native app for the **existing** SafeLink demo. Android ID `com.shreyashborikar.safelinkadmin` allows installation alongside the citizen app (`com.shreyashborikar.safelink`).

## Features
- Admin-only email/password login to Render backend; checks role with `/api/auth/me`.
- Overview analytics, recent SOS and 7-day alert counts.
- SOS queue with active/all filters, GPS map links, and confirm-before-resolve.
- Complaints (including distress flags), users and shared locations.
- Admin broadcast composer with confirmation.
- Foreground refresh every 30 seconds; manual refresh.

No admin setup secret, JWT signing secret, or Supabase service-role key is ever embedded in the APK. All privileged actions use existing backend endpoints with server-side admin authorization.

## Download APK
GitHub repository → **Actions** → **Build SafeLink Admin Android APK** → successful run → **Artifacts** → **SafeLink-Admin-Android-APK**. Download the ZIP and extract the APK.

## Local
```sh
cd admin-mobile
npm install
npm run typecheck
npx expo start
```

Default API: `https://safelinkoneandonly-sree.onrender.com`. Override with `EXPO_PUBLIC_API_URL` at build time.

## Optional Expo EAS
Link a new EAS project under your Expo account first:
```sh
cd admin-mobile
npx eas-cli init
npx eas-cli build --platform android --profile preview
```

This APK is built independently on GitHub Actions, so no Expo login is needed for the GitHub build. It shares the existing Render backend, configured Supabase persistence and Vercel admin web dashboard — no duplicate deployment/database.

**Important:** This is a prototype, not an official emergency dispatch application. Foreground polling is not push delivery, and a completed build does not establish real-world reliability. For production, use encrypted session storage, MFA, audit logs, dispatch procedures, and comprehensive device testing.
