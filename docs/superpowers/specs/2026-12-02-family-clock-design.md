# Family Clock — Design Spec

## Context
Michael wants a magical, grandparent-friendly PWA (Russian/English) where he (permanent admin) and his grandparents
(mkoichu@gmail.com, lkoichu@gmail.com) log in once with Google and see where invited family members (≤30) are,
in three views: **List**, **Map** (Google), **Weasley-style Clock**. Viewers can edit member details and add
special places. Members join via an invite link (Gmail / WhatsApp / copy), install **OwnTracks** (free, background
GPS), and can decline or later revoke via the same link. Must cost $0, run for days, be secure and fully tested,
with an HTML regression report. Repo is empty; remote `github.com/mkoichu/family-clock`.

## Decisions made (with user)
- **Backend:** Firebase **Blaze** plan (never pauses, $0 at this scale), same Google Cloud billing account as Maps.
  $1 budget alert. Firebase Hosting serves the PWA.
- **Tracking:** OwnTracks only (no browser GPS). Invite page = install → one-tap configure → allow "Always".
- **Maps:** Google Maps JS + Geocoding + Places (New).
- **Language:** Russian + English toggle (default Russian), saved per device.

## Approaches considered
1. **Firebase Blaze + OwnTracks** — chosen: 24/7 background tracking, no pausing, one billing account.
2. Supabase free + GitHub Pages — no card needed, but Maps needs a card anyway; pauses after 7 days idle.
3. Self-host on grandparents' PC — tracking stops when PC sleeps; needs a tunnel. Rejected.

## Stack (my calls)
- **Language:** TypeScript everywhere, strict mode. npm workspaces monorepo.
- **Web:** React 19 + Vite + `vite-plugin-pwa` (Workbox), `react-router`, `@vis.gl/react-google-maps`,
  Firebase JS SDK, `i18next` + `react-i18next`. Plain CSS with design tokens (no UI kit). No state library:
  React context + hooks over Firebase listeners.
- **Backend:** Cloud Functions v2 (Node 22), Firestore, Realtime Database, Firebase Auth (Google).
- **Shared:** `zod` for validating all untrusted input (OwnTracks payload, invite actions, forms).
- **Tests:** Vitest + React Testing Library (unit/component), `@firebase/rules-unit-testing` + Emulator Suite
  (rules + functions integration), Playwright (e2e against emulators, map stubbed).
- **Tooling:** ESLint + Prettier, GitHub Actions CI (lint, typecheck, all tests, upload report).

## Architecture
```
packages/shared/     domain: types, zod schemas, geo (haversine, smallest enclosing circle),
                     place matching, clock-slot resolution, staleness  (pure, 100% unit-tested)
functions/src/       owntracks.ts (HTTPS ingest), invite.ts (accept/decline/revoke),
                     enrich.ts (RTDB trigger: reverse geocode + nearby place, throttled), lib/
apps/web/src/
  app/               routing, providers (auth, i18n, data)
  features/auth      Google login, allowlist gate, logout
  features/members   list view, member editor, avatar upload (client-resized 256px WebP data URL)
  features/map       Google map, markers, search-to-center, "fit everyone" circle
  features/clock     SVG clock, one hand per member, animated
  features/places    special places CRUD (pick on map, radius slider, icon/photo)
  features/invite    viewer side: create invite + share; member side: /join/:id page
  features/admin     viewer allowlist management (admin only)
  ui/                big-button, avatar, card, tabs, tokens.css (theme)
  i18n/              ru.json, en.json
firestore.rules, database.rules.json, firebase.json
tests/e2e/, scripts/regression/
```
Map is behind a small `MapView` interface so e2e/component tests use a stub (also the swap point if provider changes).

## Data model
- `viewers/{email}` `{role:'admin'|'viewer', addedAt}` — app access allowlist.
- `members/{id}` `{name, email, phone, avatar, home:{address,lat,lng}, work:{…}, status:'invited'|'active'|'declined'|'revoked', placeInfo:{city, placeName, photoUri, at}}`
- `memberSecrets/{id}` `{tokenHash}` — no client access; functions only.
- `places/{id}` `{name, icon|photo, lat, lng, radiusM}`
- RTDB `locations/{memberId}` `{lat, lng, acc, tst, batt}` — high-frequency, no per-write cost.

## Security
- Rules: `isAdmin` = verified email `michaelkoichu@gmail.com` (hardcoded, cannot be removed).
  `isViewer` = admin or `viewers/{email}` exists. Only viewers read/write members/places/locations; only admin
  writes `viewers`. Clients never write `locations` or `memberSecrets`.
- Invite token: 32 random bytes; only its SHA-256 stored. Link: `/join/{memberId}#t={token}` (fragment never hits logs).
- OwnTracks: HTTPS Basic auth (user = memberId, pass = token). Function checks hash + `status=='active'`,
  zod-validates, drops out-of-order or >1/5s updates, writes RTDB. Revoked → 401 and location deleted.
- Maps API key restricted by HTTP referrer + API list; server key (Geocoding/Places) in Functions secret.
- Login persistence: Firebase `browserLocalPersistence` (stays logged in until Logout).

## Feature behavior
- **Invite (viewer):** "Add family member" → name → link created → three big buttons: Gmail (compose URL),
  WhatsApp (`wa.me/?text=`), Copy. Message text in chosen language.
- **Join page (member, no login):** detects iOS/Android → step 1 Install OwnTracks (store link), step 2 "Connect"
  (`owntracks:///config?inline=<base64 config>` with URL, credentials, `monitoring: move`-style precise settings),
  step 3 allow "Always". Buttons: Decline, and later (same link) **Stop sharing** → revoke.
- **List:** avatar, name, city + place name + Google place photo, matched special place icon, "updated 3 min ago".
- **Map:** member avatar markers (reused by id, no leaks), search box → pan/zoom to member,
  "Show everyone" → Welzl smallest enclosing circle drawn + fit bounds.
- **Clock:** dial slots = Home, Work, each special place, "On the way", "Lost" (stale >30 min / unknown).
  Hands animate (CSS transform) when slot changes. Same slot resolver as List/Map labels (shared package).
- **Special places:** tap map or search address, radius slider (default 150 m), icon picker or photo.
- **Enrichment:** function re-geocodes only after >150 m move or 30 min, caches in `members.placeInfo`
  (keeps Places usage inside free quota).
- **Long-running:** listeners unsubscribed on unmount; SW auto-update reload when idle; reconnect handled by SDK;
  Screen Wake Lock toggle for "kiosk" desktop use.

## UI/UX direction
Parchment + deep-navy/gold "magical" theme, serif display font for headings, min body 20 px, buttons ≥ 56 px,
WCAG AA contrast, bottom tab bar with icon + label (List / Map / Clock), max 2 taps to any action, RU/EN toggle
in settings. First build step produces a clickable UI mockup for Michael to approve before wiring data.

## Implementation order (each step = reviewed commit, pushed)
1. Commit spec to `docs/superpowers/specs/2026-12-02-family-clock-design.md`; skeleton: workspaces, TS, lint,
   Vite PWA shell, functions scaffold, firebase.json + emulators, rules stubs, test runners, CI → push.
2. `shared` domain + tests (geo, circle, matching, clock slots, schemas).
3. Rules + rules tests (allowlist, admin immutability, secrets inaccessible).
4. Functions: invite actions, OwnTracks ingest, enrichment + tests on emulators.
5. Web: theme/UI kit, i18n, auth gate, layout → mockup review with Michael.
6. Members list + editor; places; admin allowlist.
7. Map view; Clock view.
8. Invite share + Join page (OwnTracks flow).
9. Playwright e2e for all flows; fix until green.
10. Regression system: `npm run regression` runs every suite (globs pick up new tests automatically) and
    writes single-file `reports/regression-<timestamp>.html` (summary, per-suite pass/fail, durations, failures
    with messages). Add `docs/TESTING.md`.
11. Deploy to Firebase Hosting; README for grandparents' install (PWA on phone + desktop).

## What Michael must provide
1. Firebase project (console) upgraded to **Blaze**, billing account linked, $1 budget alert.
2. Enable **Google** sign-in provider in Firebase Auth.
3. Google Cloud: enable Maps JavaScript API, Geocoding API, Places API (New); create a browser key
   (referrer-restricted) + a server key; a Map ID (for advanced markers).
4. Run `firebase login` and `gh auth login` locally (I can't do interactive logins).
5. Put keys in `apps/web/.env.local` (gitignored) / `firebase functions:secrets:set`.

## Verification
- `npm run lint && npm run typecheck && npm test` green; `npm run test:emulators` (rules + functions) green;
  `npm run e2e` green; `npm run regression` produces HTML report, opened and checked.
- Manual: real phone with OwnTracks posts to deployed function → marker/hand moves within seconds on desktop;
  revoke via link stops updates; non-allowlisted Gmail is refused.

## Calls I made (check these)
- Default language Russian; clock slots as listed; stale threshold 30 min; special-place radius default 150 m;
  avatars as data URLs (no Storage service); invite token in URL fragment; precise OwnTracks "move" mode
  (more battery) — can switch to "significant" mode if batteries suffer.
- "No bugs" can't be guaranteed; the test suite + CI is the safeguard.
