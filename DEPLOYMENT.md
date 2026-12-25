# SafeLink deployment guide

> This repository is a **prototype**, not a certified emergency dispatch system. Do not use it as the only means of contacting emergency services. External map data may be missing or incorrect. SMS is sent only when Twilio is configured, and network failure can prevent delivery.

## Architecture
- `backend/`: Node 22, Express REST + WebSocket server on Render Free; single-instance in-memory cache with signed Supabase persistence.
- `dashboard/`: Create React App website on Vercel.
- `mobile/`: Expo app, deployed separately through Expo/EAS (not hosted as a native app by Render/Vercel).

## 1. Deploy the backend with Render
1. Fork/merge this branch, then choose **New > Blueprint** on Render and select this repo. Render reads the root `render.yaml`.
2. For **free demo deployment**, reuse the existing Render Free backend and use the Supabase persistence bridge (no disk needed). Set `DATA_BACKEND=supabase` and `SUPABASE_STORE_URL` as Render server environment variables. The backend generates an ephemeral EC signing key on startup and exposes only its public key under `/.well-known/safelink-store-key`. The Supabase Edge Function fetches that key from the pinned HTTPS Render URL before verifying every signed request. No signing secret needs to be copied between services or exposed in browser code. For local development, keep `DATA_BACKEND=local`. The backend refuses to start if remote storage is unavailable.
3. Set `CORS_ORIGINS` to the exact deployed Vercel site origin, e.g. `https://your-project.vercel.app`. Add custom-domain origins separated by commas. Redeploy after changing environment variables.
4. Render generates `JWT_SECRET` and `ADMIN_SETUP_KEY`. Keep both private; inspect/copy the admin key from Render environment settings if creating the first admin.
5. Optional: configure Twilio and OpenAI variables in Render's environment settings. Omitting them disables their features rather than crashing startup.
6. Confirm `https://your-render-service.onrender.com/health` returns `{"status":"ok","service":"safelink-backend"}`. Run a registration and login smoke test with demo data.

**Important:** The local JSON store is single-process only. Although the disk prevents routine data loss, the store does not provide cross-instance transactions, audit guarantees or production-grade privacy. Real emergency use requires a managed database, backup policy, role provisioning, verified responders, monitoring, and operational testing.

## 2. Deploy the dashboard with Vercel
1. Import the same GitHub repo into Vercel as a new project.
2. Select **Root Directory** = `dashboard`. Framework preset **Create React App**.
3. Install command: `npm install --include=dev`. Build command: `npm run build`. Output directory: `build`.
4. Add environment variable `REACT_APP_API_URL=https://your-render-service.onrender.com` (no trailing slash). It must be defined for Production and any Preview environments you intend to use. Redeploy whenever it changes.
5. Return to Render and add the actual Vercel origin to `CORS_ORIGINS`, then redeploy Render.
6. Open the site. Create a citizen account or use the Admin flow with your private `ADMIN_SETUP_KEY`. **Do not put the admin key in a Vercel public environment variable.** Enter it only into the admin registration form.
7. Check the browser Network/Console tabs for CORS, mixed-content, API and WebSocket errors. WebSockets use `wss://` on HTTPS.

## 3. Mobile app
Set `EXPO_PUBLIC_API_URL=https://your-render-service.onrender.com` in `mobile/.env` or your EAS build environment before testing a device. Expo native APK/IPA builds require Expo/EAS; Render and Vercel do not replace them.

## Local development
```bash
cd backend
cp .env.example .env
npm ci
npm run dev
```
In another terminal:
```bash
cd dashboard
cp .env.example .env
npm install
npm start
```
Generate real local-only JWT/admin secrets before testing. On Windows PowerShell use `Copy-Item .env.example .env`.

## Remaining limitations
- Supabase is the durable source of record when `DATA_BACKEND=supabase`; the backend caches records in memory, which is only suitable for a single instance. Historic local-only JSON data is **not** automatically imported into Supabase.
- Free hosting can sleep, throttle, expire or hit quotas. This is a demo, not reliable emergency infrastructure.
- The signed Supabase bridge remains server-only. The signer rotates on every backend restart; the Edge Function must trust only the pinned backend URL and validate its HTTPS response. Never expose database service-role credentials in browser assets.
- Unauthenticated service information from OpenStreetMap is best-effort; do not assume nearby stations or phones are verified.
- Senders/receivers need explicit Twilio authorization, correctly formatted numbers, and operational monitoring.
- WebSocket connection state is per instance; no replay or queue. Add a broker or durable event stream before scaling.
- Mobile Expo configuration and native permission flows require separate validation before publishing mobile builds.
- Configure real monitoring, incident retention and access controls before accepting real personal/location data.
