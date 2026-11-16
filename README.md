# Stride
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
