# SafeLink Admin — separate Android app

A distinct Expo / React Native APK for **approved SafeLink administrators**. It is installed alongside the citizen SafeLink APK because its Android package ID is `com.shreyashborikar.safelink.admin` (citizen: `com.shreyashborikar.safelink`).

## Connected architecture

- **Citizen APK:** `mobile/` sends demo SOS, GPS, complaints to the same backend.
- **Admin APK:** `admin-mobile/` signs in using an existing admin account and reads/modifies only backend-protected admin routes.
- **Website:** `dashboard/` continues to access the same backend and receives the same records.
- **Render API:** `https://safelinkoneandonly-sree.onrender.com` authenticates and authorizes requests and broadcasts WebSocket notifications.
- **Supabase:** the Render backend's private persistence bridge stores records; the admin APK has **no Supabase secrets or direct database access**.

Admin features: overview statistics, active/resolved SOS queue, resolve demo SOS, citizen complaint review, registered-user list, last reported GPS link to OpenStreetMap, and publish demo announcements. Admin views refresh on authenticated WebSocket events and every 15 seconds, and have pull-to-refresh.

The citizen app now displays latest broadcasts and SOS status in its home screen, refreshed automatically. The web portal reads the same data.

## Get the APK

1. Open GitHub repository **Actions → Build SafeLink Admin Android APK**.
2. Choose a successful run on `main`.
3. Download **SafeLink-Admin-Android-APK** under Artifacts and extract the ZIP.
4. Install the `.apk` on an Android device. Android may ask to allow installation from this source.

The build uses the existing free GitHub Actions approach (Expo prebuild + Gradle). **EAS Expo account linking is not required.** APK artifacts expire after 14 days; re-run the workflow if necessary. Manual `workflow_dispatch` is available in Actions.

## Local development

```sh
cd admin-mobile
npm install
npm run typecheck
npm run start
```

Set `EXPO_PUBLIC_API_URL` to your Render backend URL for a different environment. Do not put JWT secrets or Supabase service-role keys in `EXPO_PUBLIC_` variables; they are public in mobile builds.

## Administrator account

An admin must already be provisioned via the backend's protected registration/upgrade flow using `ADMIN_SETUP_KEY`. **Never put the setup key into the APK or share it with users.** This mobile app does not offer self-registration or privilege escalation. Logging in as an ordinary user is refused, and the API separately enforces admin permissions.

## Important limits

This is a **portfolio / training demo**, not a monitored emergency service. SOS and broadcasts must not be represented as confirmed emergency-service dispatch. Render free hosting can cold-start, internet connectivity is required, location information reflects the user's *last* update, and foreground realtime updates fall back to polling. Push notifications, field-operator acknowledgement workflow and guaranteed incident delivery are not implemented or tested. Real-world usage requires professional safety engineering and operational agreements.

### Startup reliability (v1.1.1)
The native Android build opts out of the React Native New Architecture supported by Expo SDK 53 to improve compatibility with older/OEM Android devices while investigating reported launch crashes. It uses static module imports and keeps a recovery screen for JavaScript render errors. The release APK is installed and opened by the GitHub Actions Android emulator test; do not distribute untested builds as verified working.
