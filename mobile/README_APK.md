# SafeLink — Android APK (free demo)

This is the existing Expo React Native **portfolio demo** app. It connects to the
live SafeLink Render backend and persists records in the existing Supabase project.
It is **not a verified emergency-response or dispatch service**. Its SOS button
submits an in-app record to the SafeLink admin demo; it does not call or text
police, hospitals, or another responder.

## Setup (first time only)

1. Sign into [Expo](https://expo.dev/) on the intended personal account.
2. In a clone of this repository, open the `mobile` folder and run:
   ```sh
   npx --yes eas-cli@latest login
   npx --yes eas-cli@latest init
   ```
   Choose the Expo account and create/link the `safelink` project. Keep the
   generated `expo.extra.eas.projectId` in `mobile/app.json` and commit it.
   It is a project identifier, not a secret.
3. Configure EAS managed Android signing the first time you create a build.
   Complete credential prompts in the official Expo flow; do not paste keystores
   or credentials in GitHub or chat.
4. Build a standalone Android APK:
   ```sh
   cd mobile
   npm install
   npx --yes eas-cli@latest build --platform android --profile preview
   ```
   The `preview` EAS profile requests `android.buildType=apk` with internal
   distribution. The result can be installed on Android without Play Store.
5. When the build finishes, open the artifact link from Expo on an Android
   device and install it. Android may ask you to allow installation from the
   browser/file manager.

### API

The app uses `https://safelinkoneandonly-sree.onrender.com` by default.
You can override it during an Expo build using the public (non-secret)
`EXPO_PUBLIC_API_URL` variable. Do not put Supabase service-role credentials,
JWT secrets, database passwords, or admin setup keys in `EXPO_PUBLIC_*`.

### Checks

```sh
cd mobile
npm install
npm run typecheck
npx expo export --platform android
```

The app uses foreground location permission. The map screen opens
OpenStreetMap in the browser; it does not need a paid Google Maps key.
Voice transcription requires a separately configured provider and may be
unavailable in the free demo. Push delivery and background monitoring have
not been configured, and the free Render service may sleep.

### Build price

EAS offers a limited free allowance. Confirm your remaining Expo Free build
allowance before running builds; this repository does not enable paid services.
There is no App Store/Play Store submission in the preview profile.
