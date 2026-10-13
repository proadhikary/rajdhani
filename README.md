# Rajdhani — Order Display System

Live order-status system for Rajdhani (Chatkare Food, IIT Delhi). Works alongside Petpooja: Petpooja prints the bill and order number; this app tracks each number from the counter to pickup and shows it on a TV, so nobody has to shout numbers.

| Screen | URL | Who uses it |
|---|---|---|
| Login | `/login` | All staff (phone number + password) |
| Cashier | `/cashier` | Types in the Petpooja order number as each order comes in. Tap **+1…+6** for the next numbers, or **Enter manually**. |
| Food Handler | `/handler` | **Queue** → tap after giving the token to the kitchen → **Preparing** → tap when the food is ready → **Ready** (the TV chimes and reads the number aloud) → tap after handing the food over → **Served**. 📣 calls the number again. Long-press any number for undo or cancel. |
| TV display | `/status` | Shows Ready / Preparing, ads, a scrolling message and the QR code. **Click once** after opening it to turn on sound (browsers block audio until you do). |
| Customer tracking | `/track` | Customers scan the QR code, enter their number, and their phone vibrates and rings when the order is ready. |
| Admin | `/admin` | Stats, order history and CSV export, staff, TV ads, settings, close day. Admins can also open Cashier and Handler. |
| QR poster | `/qr` | Printable poster with the QR code |

## How it works

- **Vite + React + TypeScript + Tailwind** single-page app, hosted on **Netlify**.
- **Supabase**: Postgres stores the orders, Realtime pushes changes to every screen in under a second, Auth handles staff logins, and Storage holds ad images and videos.
- **Netlify Functions**, which hold keys that must stay off the browser:
  - `netlify/functions/staff.mts` → `/api/staff` creates and manages staff accounts (Supabase secret key).
  - `netlify/functions/announce.mts` → `/api/announce` turns announcements into speech with **Sarvam AI** (`bulbul:v4-flash`, speaker `ritu_hi_ads_informal`). Each call is spoken first in **Indian English (`en-IN`)**, then in **Hindi (`hi-IN`)**, so the number is read in the matching language each time. The text always comes from the saved message, so the public URL can't be made to say anything else. Each order number's clip is cached at Netlify's edge, so Sarvam is called only once per number until the voice settings change. While an order is being prepared, the TV downloads its clip in advance so the call plays instantly. If Sarvam fails, the TV uses the browser's built-in voice.
- Row Level Security: the public (TV and phones) can only **read** orders from the last 16 hours. Only signed-in staff can change orders, and only admins can change settings, ads and staff.
- The same order number can't be live twice. If yesterday's order with the same number was left open, it closes itself after 8 hours.

## Setup (one time)

### 1. Database
Open the Supabase dashboard → **SQL Editor** → **New query**, paste the whole of [`supabase/schema.sql`](supabase/schema.sql) and click **Run**. It's safe to run again.

### 1b. Voice settings migration
Also run [`supabase/migrations/002_sarvam_voice.sql`](supabase/migrations/002_sarvam_voice.sql). This adds the Sarvam voice settings. New installs that run the latest `schema.sql` don't need it.

### 2. Secret keys
Supabase → **Project Settings → API Keys** → copy the **Secret key** (`sb_secret_…`).
- Locally: paste it into `.env` as `SUPABASE_SECRET_KEY=…`
- Add your Sarvam API key as `SARVAM_API_KEY` too (dashboard.sarvam.ai).
- On Netlify: **Site configuration → Environment variables** → add `SUPABASE_SECRET_KEY`, `SARVAM_API_KEY`, `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY`.

### 3. Run locally
```bash
npm install
npm run dev:netlify      # app + /api functions on http://localhost:8888
# npm run dev            # app only (staff management won't work)
```
The Netlify CLI is installed as a dev dependency, so `npm install` is enough.

### 4. Create the first admin
Open `/setup`, enter your name, phone number and password. This only works while no admin exists. Then go to **Admin → Staff** to add cashiers and food handlers.

### 5. Deploy to Netlify
Push to GitHub, then in Netlify **Add new site → Import from Git**. The build settings are read from `netlify.toml`. Add the four environment variables from step 2 and deploy.

## Hardware tips
- **TV**: any smart TV browser, a Fire Stick, or a mini PC running Chrome in full screen. To make sound start without a click, launch Chrome with `--kiosk --autoplay-policy=no-user-gesture-required https://<site>/status`.
- **Cashier / Handler**: any phone or tablet. The screen stays awake while the page is open (where the browser supports it). Add it to the home screen so it opens like an app.
- **Voice**: under **Admin → Settings**, choose Sarvam AI or the browser voice, and set the language, speaker, pace and message. Use **Test with order #103** to hear it.
