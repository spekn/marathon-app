# Stride

## Open the app

**GitHub Pages:** https://spekn.github.io/marathon-app/

The GitHub Pages build runs without a ChatGPT account or ChatGPT Sites runtime. The planner, pace calculator, workout editor, weekly hill/club adjustments, manual logs, activity backup restore, and power views run in your browser. Training records are stored on this device. Use **Settings → Export backup / Restore backup** to move them between devices or from an existing Stride backup. Clearing browser data removes local records. The public website does not publish your training records.

To install on your phone, open the Pages URL in Safari/Chrome and choose **Add to Home Screen**. App files are cached after the first online visit for offline use. Browser storage and backend-session access remain device-specific.

GitHub Pages cannot run the integration server. Live Garmin pulls, workout sending, and Stryd pulls need the optional standalone backend below. Their credentials are never requested or sent while in local-only mode. Existing activity data restored from a backup remains viewable locally. This limitation is shown in Settings.

### Build and deploy GitHub Pages

Requires Node.js 22 or later; there are no runtime npm dependencies.

```sh
npm run build:pages
```

The static output is `dist/pages`. It contains no worker server, credentials, runtime data, `.openai` files, or Sites access headers. All asset paths are relative so `/marathon-app/` works correctly.

The repository's **Deploy Stride to GitHub Pages** workflow builds and tests the project, uploads `dist/pages`, and deploys it on pushes to `main`. Enable **Settings → Pages → Build and deployment → Source: GitHub Actions** if automatic setup is refused. Future pushes deploy automatically. No GitHub Pages runtime secrets are needed.

## Standalone backend

For Garmin/Stryd sync independent of ChatGPT Sites, deploy the included backend to your own Cloudflare Workers account. This is separate from activating GitHub Pages and has not been deployed automatically. It uses Cloudflare R2, a private access key, and the same encrypted integration adapters; there is no ChatGPT sign-in requirement. The frontend remains at GitHub Pages.

1. Clone the repository locally and sign in to your Cloudflare account:

   ```sh
   npm run build:backend
   npx wrangler login
   npx wrangler r2 bucket create stride-marathon-data
   ```

2. Set two secrets. Generate each value locally and paste it at the corresponding Wrangler prompt. Keep them out of source control and chat:

   ```sh
   # Generate a random backend access key; retain it for the app's Settings.
   node -e "console.log(require('node:crypto').randomBytes(32).toString('base64url'))"
   npx wrangler secret put APP_ACCESS_TOKEN

   # Generate a separate base64 32-byte encryption key.
   node -e "console.log(require('node:crypto').randomBytes(32).toString('base64'))"
   npx wrangler secret put CREDENTIAL_ENCRYPTION_KEY
   ```

3. Confirm `wrangler.jsonc` has `FRONTEND_URL` set to `https://spekn.github.io/marathon-app/`, then deploy:

   ```sh
   npx wrangler deploy
   ```

4. In the GitHub Pages app, open **Settings → Connections → Sync backend**, enter your deployed HTTPS Worker origin (no path) and your `APP_ACCESS_TOKEN`, then connect. The browser keeps this key in session storage only; re-enter it after the browser session ends. The backend verifies the key and restricts CORS to your frontend origin.

5. Configure Garmin/Stryd inside the connected app. For Garmin publishing, register **your Worker origin + `/api/garmin/callback`** with your approved developer application. The OAuth flow returns to the GitHub Pages frontend. Provider credentials and tokens are encrypted in your R2 bucket.

The standalone backend is single-user. Its access key grants access to the owner's records, so keep it private. Tokens from the old hosting environment are not automatically transferred. Restore a Stride data backup after connecting if you want to migrate records. Retain the encryption key; replacing it without migrating encrypted credentials requires reconnecting providers.

## Develop and test

```sh
npm install            # playwright-core, for the browser tests only
npm run dev            # build and open http://localhost:4173
npm test               # build everything, then run the unit and API tests
npm run test:browser   # run the built app in your installed Chrome (BROWSER_CHANNEL=msedge for Edge)
```

- `app.js` starts the app and routes events. Buttons name their handler in `data-action`.
- `ui/` holds the screens and dialogs, `ui/store.js` the saved state and cached plan values, and `styles.css` all styling.
- `core.js`, `planner.js` and `power.js` hold the training logic shared with the Worker.
- `runtime/pages.js` (local storage or standalone backend) and `runtime/server.js` (same-origin API) are the only difference between the two builds. The build copies one of them to `ui/runtime.js`; no source text is rewritten.

Sync and send buttons only appear once Garmin or Stryd is connected.

### Weekly progress from Garmin

**Progress → Import Garmin runs** reads a `runs.json` file: a JSON list of activities as returned by Garmin's activity search. It works without the backend, and the runs stay in the browser. Runs from four weeks before the plan onwards are kept, so the load average is complete from week 1. Importing again adds new runs and updates existing ones.

Each week shows distance, time, time in each of the five heart rate zones, and training load. Zones and load are Garmin's own values; time below zone 1 is not counted.

## Original implementation notes

The notes below describe the initial server-backed version and integration behavior. `.openai/hosting.json` and the original Worker build remain as source provenance; the GitHub Pages app and standalone backend do not call the Sites hosting service. The existing original deployment is not modified by the GitHub Pages workflow.

Private marathon training app: Pfitzinger 18-week 55–70 mi plan, 21 March 2027; 36:00 10K fitness; km display. Dependency-free browser ES modules and Cloudflare Worker, with per-user R2 state and AES-GCM encrypted Garmin credentials. Hosted access is owner-private through Sites.

## Develop / validate
`npm run build` embeds the authored HTML, JS, source plan and server into `dist/server/index.js`. `npm test` verifies schedule, workout distance accounting, pace conversion, API boundaries, persistence conflict protection and connection behavior. Tests use a memory-backed bucket and mocked Garmin; they do not establish live Garmin connectivity.

## Connections
In Settings, enter a Personal API key to enable explicit activity import. The key is tested with Garmin before saving. Import is pull-on-demand, up to 500 runs, with activity IDs used for upsert. Imported activities are never represented as live without a successful provider response.

Register `https://stride-marathon-2027.clearinn3.chatgpt.site/api/garmin/callback` as your Garmin developer app callback. Enter client ID/secret in Settings and authorize using OAuth2 PKCE. Tokens and client secrets are encrypted separately from training records. Training API requires WORKOUT_IMPORT. Create, update and schedule use Garmin's v2 workout paths and Training API schedule paths. Endpoint support and the watch round trip require live verification with the approved app. No Garmin password is required.

Worker secret: `CREDENTIAL_ENCRYPTION_KEY`, a base64 32-byte AES key. Set through Sites runtime secrets; never commit or rotate without decrypting/re-encrypting existing connection records. Binding: `BUCKET` (R2).

## Delivery semantics
Workouts are sent only on a user action. App-owned workout and schedule IDs are retained. Identical sends are idempotent; edits update their known IDs. A conditional R2 lock prevents overlapping sends. Network failures after a write attempt mark that workout uncertain and prohibit automatic retries, requiring reconciliation with Garmin Connect. Do not clear uncertain records without checking the remote workout and schedule. A Worker crash can leave a lock needing reconciliation. Success means scheduled in Garmin Connect, not confirmed on the watch.

## Source and workout assumptions
Plan source: https://www.expl.space/resources/marathon_pfitz_18_70.json (126 sessions). Weekly source totals in miles: 54,56,58,62,63,55,68,66,67,58,70,65,70,60,68,55,43,54.2. Marathon is normalized to 42,195 m. Tune-up totals use the source lower bound. Consult Advanced Marathoning for execution guidance; source dataset has not been independently checked against a book copy.

Pace reference: https://joeyp.github.io/Pfitz-Pace-Tool/. Calculated directly rather than embedding the external page. LT is 10K seconds/mile +10–15 sec/mile, converted to km. Warmup/cooldown easy distance is 60/40 for LT and intervals; interval jog duration defaults to 70% of rep time; strides use 100 m jog recoveries. Those are app assumptions shown in the UI. Time-based recovery distance and total duration are estimates. Recovery/strides use open targets. AM/PM double runs are sent separately.

## Current limits
No scheduled background import, FIT/lap-level analysis, editable individual recovery steps, or HR alerts yet. Phone installation support is a manifest, not a full offline service worker. Source edits are preserved separately. The initial plan has a fixed race date; workout dates and distances are editable. Completed workout target pace versions are retained on fitness changes. Garmin activity deletion is not automatically reconciled by pull import; remove unwanted records through data backup/restore or delete imported activity data.


## Experimental Stryd PowerCenter connection
Settings → Stryd power import accepts an existing bearer token from the user's own authenticated PowerCenter browser session. No Stryd password is collected. Optional account ID is validated before URL construction; when omitted, GET /b/api/v1/users/me is used to discover it. Calendar access is verified before encrypting the token in the per-user R2 credential object. Tokens are never sent to the client, backups, logs, or third-party hosts. No membership-only MCP access is used or emulated.

Only GETs to fixed https://api.stryd.com paths are allowed: own account discovery and calendar; the adapter also allows known activity-detail and CP-history read paths for future work. The implemented sync uses calendar summaries, from the preceding 90 days, bounded to 500 activities. An unfamiliar response or 401/403 is reported; no alternate credentials or restriction bypass is attempted. The app does not fetch signed footpath URLs, second-by-second power, or proprietary footpath files. Internal API support can change and a live authenticated calendar response is still required to verify the response format for this account. Source research: user-supplied fitly strydAPI.py, plus PowerCenter's publicly served api-client and calendar UI code, checked 16 November 2026.

Stryd records are stored separately in state.strydActivities and enrich Garmin through state.strydLinks. They never enter weekly mileage totals, preventing duplicate counts. Automatic matching requires a unique start within 120 seconds plus distance within 5% and duration within 10%. Existing Garmin runs without a start timestamp need a Garmin re-sync for automatic matching, or can be matched manually. Garmin native power is never labelled Stryd. Missing metrics remain null, not zero. Critical Power is labelled as the value recorded with an activity, not a verified current CP. Summary field units are watts, metres and seconds; no watt targets are inferred from race pace.

Tests include encrypted credential storage, own-account URL validation, GET-only transport, provider 401/403 handling, changed response handling, numeric validation and conservative matching. Provider calls are mocked. No live Stryd account connection has been tested.


## Weekly planner and run-club adjustments
Training plan now includes a seven-day board for the selected week and all 18 week selectors. Drag a workout onto a day in the same week. The default Swap exchanges two single-workout dates; Move leaves destination sessions in place. Empty/multi-session destinations require Move. HTML drag/drop supports mouse; touch uses a dedicated handle with pointer tracking and scrolling; clicking the handle opens an accessible day picker. Completed/linked sessions and race day cannot be moved by planner APIs. A last-move undo is available for the current editing session. Moves are persisted with conditional R2 writes; a stale tab receives a conflict rather than overwriting newer changes.

Each week offers Original Pfitz, Monday hills + Tuesday speed club, and Tuesday hills + Thursday threshold club. Advice is derived from the original weekly LT, VO2, strides, MP and race prescriptions. Week 2 prefers the Tuesday club theme over Thursday threshold, while explicitly stating that strides are substantially less load than 5K-paced intervals. Race/taper/down weeks reduce default doses; race week retains the original taper. Tune-up and MP sessions are preserved by the option builder, and recommendations flag the additional load. Completed workouts are preserved. Weekly previews show every replaced/moved/eased workout and revised volume, then an explicit Apply saves the choice. No option is applied automatically at deployment or selected without the user's action.

Hill default is 3 x 5 minutes at controlled threshold effort, 2 min easy between reps, 15 min warm-up, 10 min cool-down; incline and dose are editable per week. Treadmill speed is only a distance estimate; uphill work exports as time/open target. Speed club is an editable template derived from 2 x (6 x 400m at 5K pace, 200m jog), with a configurable 2-minute between-set assumption. Threshold club is an editable continuous 3.6km MP + 2.4km HM + 1.2km LT progression. Its 2-park-lap warm-up defaults to 6.6km as an explicit route estimate, editable before applying. Warm-up/cool-down contribute to daily/weekly totals. Existing distance budgets are retained where they cover the new workout; minimum template distance can increase totals, and the preview shows the change. Residual flat LT/VO2/strides are removed rather than stacked. An easy/recovery slot is repurposed for hills, so unchanged distance does not mean unchanged training stress.

Weekly choices, immutable pre-adjustment snapshots and baseline snapshots live alongside edits; source plan data stays unchanged. Changing an option rebuilds from the saved baseline to avoid accumulating hill or club sessions. Undo restores the preceding prescription/dates while preserving completed records. Later manual moves are explicitly shown in replacement previews. Planner endpoints validate custom steps, known workout IDs, week boundaries, totals, and optimistic revisions. Imported activities and connections are not changed by planning actions. Changes are not automatically sent to Garmin; users must re-send changed app-owned workouts to update their existing remote records/schedules.

27 tests now cover all week/option combinations, nonduplication, totals, race/MP preservation, date placement, stable repeated/switching application, undo, completed locks, API persistence/conflicts and custom Garmin steps, in addition to earlier import/authentication tests. Provider requests remain mocked; visual drag/pointer behavior is unverified because the managed environment lacks the supported browser QA tool.
