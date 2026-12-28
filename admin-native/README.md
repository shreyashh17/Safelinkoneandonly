# SafeLink Admin 2.0 — native Android replacement

A standalone Java Android Activity with no React Native, Expo or WebView dependency. Uses the same HTTPS Render endpoints and backend-verified admin role, with setup-key-gated activation, SOS, reports, people, locations, calls and announcements. Session token is held in process memory; restart requires signing in. Foreground polling refreshes data every 15 seconds except announcement editing. No push notification or real emergency dispatch. No changes to the citizen app or backend.

The package ID remains com.shreyashborikar.safelink.admin. Sideloaded builds use debug signing; if the signature differs, uninstall the old admin app only and reinstall. APK from GitHub Actions. The old Expo code in admin-mobile is retained for reference. Native launch smoke test checks that the APK opens, the login is visible and Android has no fatal app crash. Physical-device and administrator-authenticated workflows still require validation.
