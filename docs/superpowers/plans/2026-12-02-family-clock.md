# Family Clock Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A Russian/English PWA where allowlisted Google accounts see invited family members' live OwnTracks locations as a List, a Google Map and a magical clock.

**Architecture:** npm-workspaces monorepo. `packages/shared` holds pure domain logic (geo, place matching, clock slots, zod schemas) used by both sides. `functions` (Firebase Cloud Functions v2) ingests OwnTracks posts into Realtime Database, manages invites and enriches locations with Google place info. `apps/web` (React + Vite PWA) reads Firestore + RTDB through hooks, and one `useFamily()` selector feeds all three views.

**Tech Stack:** TypeScript (strict), React 19, Vite, vite-plugin-pwa, react-router, @vis.gl/react-google-maps, i18next/react-i18next, Firebase (Auth, Firestore, RTDB, Functions v2, Hosting), zod, Vitest, React Testing Library, @firebase/rules-unit-testing, Playwright, ESLint, Prettier, GitHub Actions.

**Spec:** `docs/superpowers/specs/2026-12-02-family-clock-design.md`

## Global Constraints

- Admin email `michaelkoichu@gmail.com` is hardcoded in rules and functions, and no one can remove it. Initial viewers: `mkoichu@gmail.com`, `lkoichu@gmail.com` (seeded by script, Task 17).
- Max members: 30. Stale threshold: `STALE_MS = 30 * 60 * 1000`. Home/Work match radius: `150` m. Special place default radius: `150` m.
- Enrichment triggers only after moving more than `150` m or after `30` min since the last enrichment.
- OwnTracks ingest: drop updates whose `tst` is ≤ the last stored `tst` or less than `5` s after it. Always answer `200 []` for non-location messages.
- Invite token: 32 random bytes as base64url; store only its SHA-256 hex; link format `${origin}/join/${memberId}#t=${token}`.
- Ingest URL: `${origin}/api/owntracks` (Hosting rewrite to function `owntracks`).
- UI: body text ≥ 20px, tap targets ≥ 56px, WCAG AA contrast, default language `ru`, toggle `en`, choice in `localStorage['lang']`.
- Every user-visible string goes through i18n (`ru.json`, `en.json`, identical key sets; a test enforces this).
- Functions runtime Node 22; local dev Node ≥ 22; Java ≥ 21 for emulators.
- No new services beyond the spec: avatars are data URLs (≤ 256×256 WebP, ≤ 100 KB) in Firestore, so Firebase Storage is not used.
- Each task ends with a commit pushed to `origin main`, with the attribution trailer `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Review Focus

1. OwnTracks sends `_type` other than `location` (`lwt`, `transition`, `waypoint`), a duplicate `tst`, or an older `tst` after a reconnect. The ingest must answer `200 []` and change nothing. A 4xx answer makes OwnTracks retry forever. Test: Task 5.
2. A member has no location yet, or a stale one. The List shows "no location yet" or "last seen …", the Clock hand points at Lost, and the Map leaves them out of the circle. The circle must handle 0 and 1 points. Tests: Tasks 2, 3, 10, 12.
3. Overlapping matches: home sits inside a special place, or two special places overlap. Priority is fixed: home, then work, then the nearest containing special place. Test: Task 3.
4. Someone opens an invite link after revoke, opens it with a tampered token, or reuses it. They see a clear message, and status changes only through the transitions allowed in Task 6. Test: Task 6.
5. The desktop runs for days. Listeners are never duplicated on re-render, map markers are reused by member id, and the clock re-renders on a 60 s tick without leaking timers. Tests: Tasks 9, 12, 13.

---

## File Structure

```
package.json                     workspaces, root scripts
tsconfig.base.json               strict TS shared by all
eslint.config.js, .prettierrc
vitest.config.ts                 projects: shared, functions, web, emulators
firebase.json, .firebaserc       hosting (dist + rewrites), functions, emulators
firestore.rules, firestore.indexes.json, database.rules.json
.github/workflows/ci.yml
packages/shared/src/
  types.ts                       LatLng, Location, Member, Place, Viewer, PlaceInfo, MemberStatus
  geo.ts                         haversineMeters, smallestEnclosingCircle
  places.ts                      matchPlace
  clock.ts                       ClockSlot, buildDial, resolveSlot, slotAngle, isStale
  schemas.ts                     zod: ownTracksMessage, memberEdit, placeInput, email, inviteRequest
  index.ts
functions/src/
  index.ts                       exports all functions
  lib/admin.ts                   admin SDK init, ADMIN_EMAIL, isViewerEmail
  lib/token.ts                   newToken, hashToken, tokenMatches
  lib/basicAuth.ts               parseBasicAuth
  owntracks.ts                   handleOwnTracks (pure, deps injected) + onRequest wrapper
  invites.ts                     createInvite, respondInvite (callables)
  triggers.ts                    syncViewerMirror, cleanupDeletedMember
  enrich.ts                      shouldEnrich, fetchPlaceInfo, onLocationWritten
apps/web/
  index.html, vite.config.ts, public/icons/*
  src/main.tsx, src/app/{App.tsx, routes.tsx, providers.tsx}
  src/lib/firebase.ts            init + emulator wiring
  src/lib/useNow.ts
  src/i18n/{index.ts, ru.json, en.json}
  src/ui/{tokens.css, BigButton.tsx, Avatar.tsx, Card.tsx, TabBar.tsx, Dialog.tsx}
  src/features/auth/{useAuth.ts, LoginScreen.tsx, AuthGate.tsx}
  src/features/data/{useCollection.ts, useRtdbValue.ts, useFamily.ts, repos.ts}
  src/features/members/{ListView.tsx, MemberEditor.tsx, resizeAvatar.ts}
  src/features/places/{PlacesPage.tsx, PlaceEditor.tsx}
  src/features/admin/ViewersPage.tsx
  src/features/map/{MapView.ts, GoogleMapView.tsx, StubMapView.tsx, MapPage.tsx}
  src/features/clock/{ClockPage.tsx, ClockFace.tsx}
  src/features/invite/{InviteDialog.tsx, shareLinks.ts, JoinPage.tsx, owntracksConfig.ts}
  src/features/settings/SettingsPage.tsx
tests/
  emulators/{firestore.rules.test.ts, database.rules.test.ts, invites.test.ts, triggers.test.ts}
  e2e/{playwright.config.ts, *.spec.ts, seed.ts}
scripts/
  regression/{run.mjs, render.mjs, render.test.mjs}
  seed-viewers.mjs
docs/TESTING.md, README.md
```

---

### Task 1: Skeleton infrastructure

**Files:**
- Create: everything in the root list above (empty rules deny all), `packages/shared/src/index.ts`, `functions/src/index.ts`, `apps/web` Vite PWA shell, `.gitignore` (`node_modules`, `dist`, `lib`, `.env*.local`, `reports/`, `.DS_Store`, `*-debug.log`), `apps/web/.env.example`, `.github/workflows/ci.yml`, `README.md` (prerequisites only).
- Test: `packages/shared/src/index.test.ts`, `apps/web/src/app/App.test.tsx`, `functions/src/index.test.ts`

**Interfaces:**
- Produces root scripts: `lint`, `typecheck`, `test` (vitest projects shared+functions+web), `test:emulators` (`firebase emulators:exec --only auth,firestore,database,functions "vitest run --project emulators"`), `e2e`, `regression`, `dev` (emulators + vite), `build`, `deploy`.
- Produces `.env.example` keys: `VITE_FIREBASE_API_KEY, VITE_FIREBASE_AUTH_DOMAIN, VITE_FIREBASE_PROJECT_ID, VITE_FIREBASE_DATABASE_URL, VITE_FIREBASE_APP_ID, VITE_MAPS_API_KEY, VITE_MAPS_MAP_ID, VITE_USE_EMULATORS, VITE_MAP_PROVIDER`.
- `firebase.json` hosting: public `apps/web/dist`, rewrite `/api/owntracks` → function `owntracks`, SPA fallback `**` → `/index.html`; emulator ports: auth 9099, firestore 8080, database 9000, functions 5001, hosting 5000, ui 4000.

- [ ] **Step 1: Commit spec and plan first**

```bash
git rm --cached .DS_Store 2>/dev/null; git add docs/superpowers
git commit -m "docs: add Family Clock design spec and implementation plan"
```

- [ ] **Step 2: Scaffold workspaces, install deps** (latest stable versions, exact-pinned in lockfile). Root uses the `"workspaces": ["packages/*", "functions", "apps/*"]` field. The shared package name is `@family-clock/shared`, consumed by the others as a workspace dependency and built with `tsc`.

- [ ] **Step 3: Write smoke tests**

```ts
// packages/shared/src/index.test.ts
it('exports version', () => expect(SHARED_VERSION).toBe('0.1.0'));
// apps/web/src/app/App.test.tsx
it('renders app title', () => { render(<App />); expect(screen.getByText(/Family Clock|Семейные часы/)).toBeInTheDocument(); });
// functions/src/index.test.ts
it('exports owntracks placeholder', () => expect(typeof fns.owntracks).toBe('function'));
```

- [ ] **Step 4: Run** `npm run lint && npm run typecheck && npm test && npm run build`. Expected: all green, `apps/web/dist/manifest.webmanifest` exists.
- [ ] **Step 5: CI.** `ci.yml` on push/PR runs these steps: Node 22, Java 21 (temurin), `npm ci`, lint, typecheck, test, `test:emulators`, `e2e`, `regression`, then uploads `reports/` as an artifact.
- [ ] **Step 6: Commit and push.** `git commit -m "chore: project skeleton (workspaces, PWA shell, functions, firebase config, test runners, CI)"` then `git push -u origin main`. If the push is not authenticated, stop and ask Michael to run `gh auth login` (or set up a credential helper).

---

### Task 2: Shared types and geometry

**Files:** Create `packages/shared/src/{types.ts, geo.ts}`, Test `packages/shared/src/geo.test.ts`

**Interfaces:**
- Produces types:
  - `LatLng { lat: number; lng: number }`
  - `Location extends LatLng { acc?: number; tst: number /* epoch s */; batt?: number }`
  - `MemberStatus = 'invited' | 'active' | 'declined' | 'revoked'`
  - `Address { address: string; lat: number; lng: number }`
  - `PlaceInfo extends LatLng { city?: string; placeName?: string; photoUri?: string; at: number /* epoch ms */ }`
  - `Member { id; name; email?; phone?; avatar?; home?: Address; work?: Address; status: MemberStatus; placeInfo?: PlaceInfo }`
  - `Place { id; name; icon: string /* emoji */; photo?: string; lat; lng; radiusM: number }`
  - `Viewer { email; role: 'admin' | 'viewer' }`
- Produces `haversineMeters(a: LatLng, b: LatLng): number`, `smallestEnclosingCircle(points: LatLng[]): { center: LatLng; radiusM: number } | null`

- [ ] **Step 1: Failing tests**

```ts
it('haversine Tel Aviv–Jerusalem ≈ 54 km', () => expect(haversineMeters({lat:32.0853,lng:34.7818},{lat:31.7683,lng:35.2137})/1000).toBeCloseTo(53.9, 0));
it('haversine same point = 0', ...);
it('circle of [] is null', () => expect(smallestEnclosingCircle([])).toBeNull());
it('circle of one point has radius 0 at that point', ...);
it('circle of two points: center midpoint, radius half distance (±1 m)', ...);
it('circle encloses all of 30 random points within ±1 m and is minimal (some point on boundary within 1 m)', ...); // loop 200 seeds
```

- [ ] **Step 2: Run** `npx vitest run --project shared`. Expected: FAIL (not defined).
- [ ] **Step 3: Implement.** Write Welzl's algorithm (iterative with random shuffle) on a local equirectangular projection in metres, centered on the points' mean latitude. This is accurate at family scale. For spans over 1000 km, the circle radius is padded by 0.5% instead. Add the code comment `shortcut: equirectangular projection, switch to spherical if family spans continents`.
- [ ] **Step 4: Run.** Expected: PASS.
- [ ] **Step 5: Commit** `feat(shared): domain types and geometry (haversine, smallest enclosing circle)`, then push.

---

### Task 3: Place matching, clock slots, schemas

**Files:** Create `packages/shared/src/{places.ts, clock.ts, schemas.ts}`, Tests alongside (`*.test.ts`)

**Interfaces:**
- Consumes: Task 2 types, `haversineMeters`.
- Produces:
  - `matchPlace(p: LatLng, places: Place[]): Place | null`: the nearest place whose `radiusM` contains `p`.
  - `type ClockSlot = { kind: 'home' | 'work' | 'travel' | 'lost' } | { kind: 'place'; placeId: string }`
  - `STALE_MS`, `HOME_WORK_RADIUS_M = 150`, `isStale(loc: Location | null, nowMs: number): boolean` (null counts as stale)
  - `resolveSlot(member: Member, loc: Location | null, places: Place[], nowMs: number): ClockSlot`. Priority: stale → `lost`, home within 150 m, work within 150 m, `matchPlace`, otherwise `travel`.
  - `buildDial(places: Place[]): ClockSlot[]`: order home, work, places sorted by `name.localeCompare`, travel, lost.
  - `slotAngle(dial: ClockSlot[], slot: ClockSlot): number`: degrees, 0 = top, clockwise, evenly spaced; `-1` if not on the dial.
  - zod: `ownTracksMessageSchema` (discriminated: `location` with lat ∈ [-90,90], lon ∈ [-180,180], integer `tst` > 0, optional `acc` ≥ 0, `batt` 0–100; everything else is `{ _type: string }` passthrough), `memberEditSchema` (name 1–60 chars trimmed, email optional valid, phone optional `/^\+?[0-9 ()-]{6,20}$/`, avatar optional `data:image/` ≤ 140 000 chars, home/work optional Address), `placeInputSchema` (name 1–40, icon 1–8 chars, lat/lng ranges, radiusM 30–5000), `emailSchema` (lowercased gmail/googlemail or any valid email), `inviteRespondSchema` `{ memberId: string(1–64), token: string(43), action: 'info'|'accept'|'decline'|'revoke' }`.

- [ ] **Step 1: Failing tests (key cases)**

```ts
it('lost when location null', () => expect(resolveSlot(m, null, [], NOW)).toEqual({kind:'lost'}));
it('lost when tst older than 30 min', ...);
it('home wins when home is inside a special place', ...);      // Review Focus 3
it('nearest of two overlapping places wins', ...);              // Review Focus 3
it('travel when matches nothing', ...);
it('buildDial order: home, work, A-place, B-place, travel, lost', ...);
it('slotAngle spaces 6 slots at 60°', () => expect(slotAngle(dial, {kind:'work'})).toBe(60));
it('slotAngle -1 for deleted place', ...);
it('ownTracks schema accepts lwt as passthrough and rejects lat 91', ...);
it('memberEdit trims name and rejects empty', ...);
```

- [ ] **Step 2: Run, and confirm FAIL. Step 3: Implement. Step 4: Run, and confirm PASS.**
- [ ] **Step 5: Commit** `feat(shared): place matching, clock slot resolution, input schemas`, then push.

---

### Task 4: Security rules and rules tests

**Files:** Modify `firestore.rules`, `database.rules.json`. Test `tests/emulators/{firestore.rules.test.ts, database.rules.test.ts}`

**Interfaces:**
- Produces Firestore rules:
  - `isAdmin()`: `request.auth.token.email == 'michaelkoichu@gmail.com' && email_verified`.
  - `isViewer()`: admin, or `exists(/viewers/$(email))` with email verified.
  - `viewers/{email}`: `get` if viewer or own email; `list` if viewer; `write` only if admin and `email != admin`.
  - `members/{id}`: read if viewer; `update` if viewer and `affectedKeys().hasOnly(['name','email','phone','avatar','home','work'])` and name is a 1–60 string; `delete` if viewer; `create` is false (functions only).
  - `memberSecrets/**`: no client access at all.
  - `places/{id}`: read/write if viewer, with field validation that mirrors `placeInputSchema`.
- Produces RTDB rules:
  - `locations/$id`: `.read` if `auth.token.email_verified` and (admin email, or `root.child('viewerMirror').child(auth.token.email.replace('.', ',')).exists()`); `.write` false.
  - `viewerMirror`: read and write false. Only functions write it, through the admin SDK.

- [ ] **Step 1: Failing tests** with `@firebase/rules-unit-testing`. Cover:
  - admin reads and writes viewers;
  - a viewer cannot write viewers;
  - nobody can delete `viewers/michaelkoichu@gmail.com`;
  - a stranger cannot read members;
  - an unverified email is denied;
  - a viewer can update a member's name but not `status` or `placeInfo`;
  - a viewer cannot create members;
  - nobody can read `memberSecrets`;
  - a place with radius 10 is rejected;
  - RTDB: a mirrored viewer reads locations, a stranger cannot, and no client can write.
- [ ] **Step 2: Run** `npm run test:emulators`. Expected: FAIL (deny-all stubs).
- [ ] **Step 3: Write the rules. Step 4: Run, and confirm PASS.**
- [ ] **Step 5: Commit** `feat(security): firestore and rtdb rules with allowlist + admin lock`, then push.

---

### Task 5: OwnTracks ingest

**Files:** Create `functions/src/lib/{admin.ts, token.ts, basicAuth.ts}`, `functions/src/owntracks.ts`. Tests `functions/src/{lib/token.test.ts, lib/basicAuth.test.ts, owntracks.test.ts}`

**Interfaces:**
- Produces:
  - `ADMIN_EMAIL`, `isViewerEmail(email: string): Promise<boolean>`
  - `newToken(): string`, `hashToken(t: string): string`, `tokenMatches(t: string, hash: string): boolean` (uses `timingSafeEqual`)
  - `parseBasicAuth(header: string | undefined): { user: string; pass: string } | null`
  - `interface IngestDeps { getStatus(id): Promise<MemberStatus | null>; getTokenHash(id): Promise<string | null>; getLastTst(id): Promise<number | null>; writeLocation(id, loc: Location): Promise<void> }`
  - `handleOwnTracks(deps: IngestDeps, authHeader: string | undefined, body: unknown): Promise<{ status: number; body: unknown }>`
  - `owntracks` (an `onRequest`, POST only, max instances 2)

- [ ] **Step 1: Failing tests** for `handleOwnTracks`, using in-memory deps:

```ts
it('401 when no/invalid auth or wrong token', ...);
it('401 when member status is revoked/declined/invited', ...);
it('200 [] and writes location for valid active member', ...);
it('200 [] and no write for _type lwt/transition/waypoint', ...);        // Review Focus 1
it('200 [] and no write when tst <= last or < last+5', ...);             // Review Focus 1
it('200 [] and no write for invalid lat (never 4xx on bad payload)', ...);
it('maps lon->lng, keeps acc,batt', ...);
```

  Also cover `basicAuth` (malformed base64, missing colon) and `token` (round-trip, mismatch of different length → false, no throw).
- [ ] **Step 2: Run, and confirm FAIL. Step 3: Implement.** The wrapper adapts Firestore (`members`, `memberSecrets`) and RTDB (`locations/{id}`) into `IngestDeps`. **Step 4: Run, and confirm PASS.**
- [ ] **Step 5: Commit** `feat(functions): authenticated OwnTracks ingest into RTDB`, then push.

---

### Task 6: Invites and triggers

**Files:** Create `functions/src/{invites.ts, triggers.ts}`. Test `tests/emulators/{invites.test.ts, triggers.test.ts}`

**Interfaces:**
- Consumes: Task 5 `lib/*`, the `inviteRespondSchema` schema.
- Produces:
  - `createInvite` callable, which requires a viewer.
    - Input: `{ name: string } | { memberId: string }`. A new member gets `status: 'invited'`. An existing member gets a rotated token, and its status becomes `'invited'` unless it is `'active'`.
    - Fails with `resource-exhausted` when 30 members already exist and a new one is requested.
    - Returns `{ memberId: string; token: string }`.
  - `respondInvite` callable, with no auth. Input is `inviteRespondSchema`.
    - Returns `{ name: string; status: MemberStatus; ingestUrl?: string }`.
    - A bad token gives `permission-denied` with one message, the same for an unknown member.
    - Allowed transitions: accept from `invited|declined|revoked` to `active`; decline from `invited` to `declined`; revoke from `active` to `revoked`, which also deletes `locations/{id}`.
    - Any other transition gives `failed-precondition`.
  - `syncViewerMirror`: on `viewers/{email}` written, sets or removes `viewerMirror/{email with . → ,}`.
  - `cleanupDeletedMember`: on `members/{id}` deleted, deletes `memberSecrets/{id}` and `locations/{id}`.

- [ ] **Step 1: Failing emulator tests:**
  - a stranger's `createInvite` is denied;
  - a viewer's create returns a 43-char token, and only its hash is stored;
  - the 31st member is rejected;
  - info, then accept, then revoke works, and the location is removed;
  - revoke then accept (re-join) works;
  - decline from active fails;
  - a tampered token is denied and changes nothing (Review Focus 4);
  - the viewer mirror is added and removed;
  - deleting a member cleans up its secret and location.
- [ ] **Step 2: Run, and confirm FAIL. Step 3: Implement. Step 4: Run, and confirm PASS.**
- [ ] **Step 5: Commit** `feat(functions): invite lifecycle callables and cleanup triggers`, then push.

---

### Task 7: Location enrichment

**Files:** Create `functions/src/enrich.ts`. Test `functions/src/enrich.test.ts`

**Interfaces:**
- Produces:
  - `shouldEnrich(prev: PlaceInfo | undefined, loc: Location, nowMs: number): boolean`: true when there is no `prev`, the move is over 150 m, or more than 30 min has passed.
  - `fetchPlaceInfo(loc: LatLng, apiKey: string, fetchFn = fetch): Promise<Omit<PlaceInfo, 'at'>>`. It calls Geocoding with `result_type=locality` for the city. It calls Places (New) `places:searchNearby` with `rankPreference: DISTANCE`, `radius: 50`, `maxResultCount: 1`, and field mask `places.displayName,places.photos`. For the photo it calls `.../media?maxWidthPx=400&skipHttpRedirect=true`. Each part is optional, and a failure leaves that field undefined.
  - `onLocationWritten`: an `onValueWritten('locations/{memberId}')` trigger using the secret `MAPS_SERVER_KEY`. It merges the result into `members/{id}.placeInfo`.

- [ ] **Step 1: Failing tests** with a stubbed `fetchFn`. Cover the `shouldEnrich` thresholds (149 m no, 151 m yes, 29 min no, 31 min yes). The parser extracts the city, place name and photoUri. A Places 500 still returns the city. A network throw returns `{lat,lng}` only.
- [ ] **Step 2–4:** Fail, implement, pass.
- [ ] **Step 5: Commit** `feat(functions): throttled reverse-geocode + nearby place enrichment`, then push.

---

### Task 8: Web foundation — theme, i18n, auth, shell (mockup checkpoint)

**Files:** Create `apps/web/src/lib/{firebase.ts, useNow.ts}`, `src/i18n/*`, `src/ui/*`, `src/features/auth/*`, `src/app/*`, `src/features/settings/SettingsPage.tsx`. Tests: `src/i18n/keys.test.ts`, `src/features/auth/AuthGate.test.tsx`, `src/ui/TabBar.test.tsx`, `src/lib/useNow.test.ts`

**Interfaces:**
- Produces:
  - `auth`, `db`, `rtdb`, `functions` from `lib/firebase.ts`. Persistence is `browserLocalPersistence`. It connects to the emulators when `VITE_USE_EMULATORS === 'true'`.
  - `useAuth(): { status: 'loading' | 'signedOut' | 'denied' | 'viewer'; user: User | null; isAdmin: boolean; signIn(): Promise<void>; signOut(): Promise<void> }`. `denied` means the `getDoc(viewers/{email})` call is missing or blocked. `isAdmin` is the email check.
  - `useNow(intervalMs: number): number`
  - Routes: `/` redirects to `/list`, plus `/list`, `/map`, `/clock`, `/places`, `/settings`, `/admin` (admin only), and `/join/:memberId` (public, outside AuthGate).
  - UI components: `BigButton`, `Avatar({src,name,size})` (initials fallback), `Card`, `TabBar`, `Dialog`. CSS tokens: `--color-parchment`, `--color-navy`, `--color-gold`, `--font-display` (Cormorant Garamond, self-hosted), `--font-body` (system sans), `--text-base: 20px`, `--tap: 56px`.
  - The Settings page has the RU/EN toggle, logout, and a "Keep screen on" Wake Lock toggle that releases on unmount.
  - Service worker: `registerType: 'prompt'`. When an update is waiting, it applies itself (`updateSW(true)`) after 5 min with no user input, so a desktop left open for days picks up new versions.

- [ ] **Step 1: Failing tests:**
  - `ru.json` and `en.json` have identical key sets;
  - AuthGate shows the login for signedOut, a "no access" screen with a logout button for denied, and children for viewer;
  - TabBar has 3 links with visible text and an icon, and `aria-current` is set on the active tab;
  - `useNow` clears its interval on unmount (fake timers, `clearInterval` spy);
  - the idle updater calls `updateSW(true)` only after 5 idle minutes (fake timers).
- [ ] **Step 2–4:** Fail, implement, pass. Lighthouse PWA installability check: `npm run build && npx vite preview` passes manifest + SW.
- [ ] **Step 5: Mockup checkpoint.** Run `npm run dev` with `VITE_MAP_PROVIDER=stub` and the seed data, and send Michael screenshots of List/Map/Clock in RU. Wait for his visual approval and apply his tweaks before Tasks 10–14 finalize visuals.
- [ ] **Step 6: Commit** `feat(web): theme, i18n ru/en, google auth gate, app shell`, then push.

---

### Task 9: Web data layer

**Files:** Create `apps/web/src/features/data/{useCollection.ts, useRtdbValue.ts, useFamily.ts, repos.ts}`. Tests `*.test.ts(x)` with mocked firebase modules.

**Interfaces:**
- Produces:
  - `useCollection<T>(path: string, parse: (id: string, data: unknown) => T | null): { data: T[]; error: Error | null; loading: boolean }`. It drops docs that fail to parse and logs them once.
  - `useRtdbValue<T>(path: string): T | null`
  - `useMembers()`, `usePlaces()`, `useViewers()`, `useLocations(): Record<string, Location>`
  - `interface FamilyEntry { member: Member; location: Location | null; slot: ClockSlot; place: Place | null; stale: boolean }`
  - `useFamily(): { entries: FamilyEntry[]; places: Place[]; loading: boolean }`. It covers active members only, sorted by name. It is memoised on members, locations, places and the `useNow(60_000)` tick.
  - repos:
    - `membersRepo.update(id, patch: MemberEdit)` and `membersRepo.remove(id)`
    - `placesRepo.create(input)`, `placesRepo.update(id, input)`, `placesRepo.remove(id)`
    - `viewersRepo.add(email)` and `viewersRepo.remove(email)`
    - `invitesApi.create(arg)` and `invitesApi.respond(req)`

  Every write validates with the shared zod schema before sending.

- [ ] **Step 1: Failing tests:**
  - `useCollection` subscribes once and unsubscribes on unmount; rerendering with the same path does not resubscribe (Review Focus 5);
  - `useFamily` excludes invited/declined members, gives a null location a `lost` slot, and recomputes when `useNow` ticks;
  - `membersRepo.update` rejects an empty name without calling Firestore.
- [ ] **Step 2–4:** Fail, implement, pass.
- [ ] **Step 5: Commit** `feat(web): realtime data hooks, family selector, validated repositories`, then push.

---

### Task 10: List view and member editor

**Files:** Create `apps/web/src/features/members/{ListView.tsx, MemberEditor.tsx, resizeAvatar.ts}`. Tests alongside.

**Interfaces:**
- Consumes: `useFamily`, `membersRepo`, `Avatar`, `Dialog`.
- Produces:
  - `resizeAvatar(file: File, size = 256): Promise<string>`: a WebP data URL via `createImageBitmap` + `OffscreenCanvas`, with a `<canvas>` fallback.
  - The ListView row shows the avatar, the name, and the place line in this order: special place (icon + name), else `placeInfo.placeName`, else city. It also shows the Google photo thumbnail (if any) and "updated N min ago". A stale row shows "last seen …". A row with no location shows "no location yet".
  - Tapping a row opens MemberEditor. MemberEditor has fields name, email, phone, avatar (camera/file), home and work addresses (text + "Pick on map", which uses Geocoding through the Maps JS geocoder). It also has Delete with confirm, and Re-send invite.

- [ ] **Step 1: Failing tests:**
  - the row shows the special place over the city;
  - the "no location yet" text renders in RU;
  - the editor shows a field error for an invalid phone and does not save;
  - save calls `membersRepo.update` with trimmed values;
  - delete needs confirmation;
  - `resizeAvatar` output starts with `data:image/webp` and is ≤ 100 KB for a 4000×3000 input (mocked canvas).
- [ ] **Step 2–4:** Fail, implement, pass.
- [ ] **Step 5: Commit** `feat(web): family list view and member editor`, then push.

---

### Task 11: Special places and viewer admin

**Files:** Create `apps/web/src/features/places/{PlacesPage.tsx, PlaceEditor.tsx}`, `apps/web/src/features/admin/ViewersPage.tsx`. Tests alongside.

**Interfaces:**
- Consumes: `placesRepo`, `viewersRepo`, `useViewers`, `MapView` (Task 12; until then the stub provider renders).
- Produces:
  - PlaceEditor has name, an emoji icon grid of 24 preset icons plus an optional photo (resized like avatars), location by search or tap on map, and a radius slider (30–5000 m, default 150) with a live circle preview.
  - ViewersPage is admin only. It lists viewers, adds a Gmail address, and removes viewers. The admin row has no remove button.

- [ ] **Step 1: Failing tests:**
  - the radius slider defaults to 150;
  - save is blocked without a location;
  - ViewersPage is hidden from non-admin and redirects;
  - the admin row has no delete control;
  - adding `Foo@Gmail.com` stores `foo@gmail.com`.
- [ ] **Step 2–4:** Fail, implement, pass.
- [ ] **Step 5: Commit** `feat(web): special places editor and viewer allowlist admin`, then push.

---

### Task 12: Map view

**Files:** Create `apps/web/src/features/map/{MapView.ts, GoogleMapView.tsx, StubMapView.tsx, MapPage.tsx}`. Tests `MapPage.test.tsx`, `GoogleMapView.test.tsx` (mocked `@vis.gl/react-google-maps`).

**Interfaces:**
- Produces:
  - `interface MapViewProps { entries: FamilyEntry[]; places: Place[]; focus: LatLng | null; circle: { center: LatLng; radiusM: number } | null; onSelectMember(id: string): void; onPick?(p: LatLng): void }`
  - `MapView` component, chosen by `VITE_MAP_PROVIDER` (`google` | `stub`).
  - `GoogleMapView` uses `AdvancedMarker` with the avatar (a gold ring when the member is at a special place), keyed by member id. Places render as icon markers with faint radius circles. A `Circle` renders when `circle` is set. `fitBounds` runs on the circle bounds.
  - `MapPage` has a search box that filters with `toLocaleLowerCase()` substring match over names and centers on the selection, plus a "Show everyone" toggle that uses `smallestEnclosingCircle` of non-stale entries.

- [ ] **Step 1: Failing tests:**
  - the search "аня" finds "Аня Койху" (Cyrillic, case-insensitive);
  - selecting a result sets focus to that member's location;
  - "Show everyone" with 0 non-stale entries shows a friendly message and no circle (Review Focus 2);
  - with 1 entry it centers and shows no circle;
  - rerendering with an updated location keeps the marker count equal to the entry count (Review Focus 5).
- [ ] **Step 2–4:** Fail, implement, pass.
- [ ] **Step 5: Commit** `feat(web): google map view with search and enclosing circle`, then push.

---

### Task 13: Clock view

**Files:** Create `apps/web/src/features/clock/{ClockPage.tsx, ClockFace.tsx, clock.css}`. Tests `ClockFace.test.tsx`

**Interfaces:**
- Consumes: `buildDial`, `slotAngle`, `useFamily`.
- Produces: `ClockFace({ dial: ClockSlot[]; hands: { id: string; name: string; avatar?: string; angle: number }[]; labels: Record<string, string> })`. It renders a responsive SVG (viewBox 0 0 1000 1000) with brass/parchment styling and a slot label + icon on the rim for each dial entry. Each hand is a `<g>` with `transform: rotate(angle)` and a CSS transition of 1.5 s ease-in-out (disabled under `prefers-reduced-motion`). The hand ends in the member's avatar and name. Hands pointing at the same slot fan out by ±6° per extra hand, so they never overlap fully. Tapping a hand opens the MemberEditor.

- [ ] **Step 1: Failing tests:**
  - the dial renders 6 labels for 2 places;
  - a hand for the work slot has `rotate(60` in its transform;
  - three hands on the same slot get distinct angles;
  - the hand of a deleted place's member points at travel (via `resolveSlot`, not -1);
  - unmount leaves no timers (fake timers).
- [ ] **Step 2–4:** Fail, implement, pass.
- [ ] **Step 5: Commit** `feat(web): magical family clock view`, then push.

---

### Task 14: Invite sharing and Join page

**Files:** Create `apps/web/src/features/invite/{InviteDialog.tsx, shareLinks.ts, JoinPage.tsx, owntracksConfig.ts}`. Tests alongside.

**Interfaces:**
- Consumes: `invitesApi`.
- Produces:
  - `buildInviteLink(origin: string, memberId: string, token: string): string`
  - `gmailComposeUrl(to: string, subject: string, body: string): string`, which builds `https://mail.google.com/mail/?view=cm&fs=1&to=…&su=…&body=…`
  - `whatsappUrl(text: string, phone?: string): string`, which builds `https://wa.me/<digits>?text=…` or `https://wa.me/?text=…`
  - `buildOwnTracksConfig(a: { ingestUrl: string; memberId: string; token: string; name: string }): Record<string, unknown>`, which returns `{ _type: 'configuration', mode: 3, url, auth: true, username: memberId, password: token, deviceId: 'phone', tid: initials(name) (2 chars), monitoring: 2, locatorDisplacement: 50, locatorInterval: 60, pubRetain: false }`. Add the code comment `shortcut: field names per OwnTracks docs; verify on real iOS+Android in Task 17`.
  - `ownTracksDeepLink(config): string`, which builds `'owntracks:///config?inline=' + base64url(JSON)`
  - Store links: iOS `https://apps.apple.com/app/owntracks/id692424691`, Android `https://play.google.com/store/apps/details?id=org.owntracks.android`.
  - `InviteDialog` has name input, then creates the invite, then shows 3 big buttons: Gmail, WhatsApp, Copy (with a "Copied!" toast).
  - `JoinPage` reads the token from `location.hash`, then calls `respond('info')`. It renders by status:
    - invited, declined or revoked: a welcome card with three numbered steps (Install, Connect, Allow "Always"). It highlights the button for the detected OS. Below are "Join" (accept) and "No thanks" (decline).
    - active: "You are sharing" with Reconnect OwnTracks and "Stop sharing" (confirm, then revoke, then instructions to uninstall).
    - bad token: "This link is not valid, ask the family for a new one".
    - The language follows `navigator.language` (ru*, else en) and has the toggle.

- [ ] **Step 1: Failing tests:**
  - the invite link puts the token after `#t=`;
  - the WhatsApp URL encodes Cyrillic;
  - the deep link decodes back to a config with `mode 3` and the right username;
  - JoinPage with a bad token shows the invalid message and no buttons;
  - for an active member, stop-sharing requires confirm and calls revoke;
  - an iOS UA highlights the App Store link.
- [ ] **Step 2–4:** Fail, implement, pass.
- [ ] **Step 5: Commit** `feat(web): invite sharing and OwnTracks join flow`, then push.

---

### Task 15: End-to-end tests

**Files:** Create `tests/e2e/{playwright.config.ts, seed.ts, auth.spec.ts, list.spec.ts, map.spec.ts, clock.spec.ts, places.spec.ts, invite.spec.ts, admin.spec.ts}`

**Interfaces:**
- Consumes: the emulators (via `firebase emulators:exec`), `VITE_USE_EMULATORS=true`, `VITE_MAP_PROVIDER=stub`, and the Auth emulator popup sign-in with fake Google accounts.
- Produces: `seed.ts` exports `seed({ members, places, viewers, locations })` using the admin SDK against the emulators, and `postOwnTracks(memberId, token, body)`, which POSTs to the functions emulator.

- [ ] **Step 1: Write specs** (Chromium desktop plus Pixel 7 mobile viewport):
  - a stranger Gmail sees "no access";
  - grandma logs in, reloads, and is still logged in; logout returns to login;
  - an OwnTracks post appears in the List within 3 s;
  - the Clock hand moves to Home after a post at home coordinates;
  - searching the map centers the member;
  - "Show everyone" draws the stub circle;
  - a place is created, a member posts inside it, and the List shows the place icon;
  - full invite: viewer creates, member accepts, posts, revokes; the next post gives 401 and the member is gone from the List;
  - admin adds and removes a viewer, and the removed viewer is denied on next load;
  - the RU/EN toggle switches labels.
- [ ] **Step 2: Run** `npm run e2e`. Fix failures in the owning code (not in tests) until all pass.
- [ ] **Step 3: Commit** `test(e2e): full user journeys against emulators`, then push.

---

### Task 16: Regression system and HTML report

**Files:** Create `scripts/regression/{run.mjs, render.mjs, render.test.mjs}`, `docs/TESTING.md`. Modify root `package.json` (the `regression` script).

**Interfaces:**
- Produces:
  - `run.mjs` runs in order: shared+functions+web (vitest `--reporter=json --outputFile=reports/raw/unit.json`), emulators (same, `emulators.json`), Playwright (`--reporter=json` to `reports/raw/e2e.json`). It continues after failures, then calls `render`. The exit code is non-zero if anything failed.
  - `render(results: SuiteResult[], meta: { startedAt, durationMs, gitSha, gitBranch }): string`, where `SuiteResult = { name: string; tests: { file: string; title: string; status: 'passed'|'failed'|'skipped'; durationMs: number; error?: string }[] }`. The output is one self-contained HTML file (inline CSS + SVG, no network): a header with a big pass/fail badge, a donut of pass/fail/skip, per-suite collapsible tables, the slowest 10 tests, failures first with error text (HTML-escaped). It uses the app's navy/gold theme.
  - It writes `reports/regression-YYYYMMDD-HHmmss.html` and `reports/latest.html`.
  - New tests are picked up automatically by the existing globs (`**/*.test.ts(x)`, `tests/emulators/*.test.ts`, `tests/e2e/*.spec.ts`). `TESTING.md` explains this in 5 lines.

- [ ] **Step 1: Failing tests** for `render`: it escapes `<script>` in an error message; the counts in the header match the input; with failures the badge reads "FAILED", failures are listed first, and the file has no external `src=`/`href=http`.
- [ ] **Step 2–4:** Fail, implement, pass. Then run `npm run regression`, open `reports/latest.html`, and check that all suites show green.
- [ ] **Step 5: Commit** `test: one-command regression run with HTML report`, then push.

---

### Task 17: Deploy and handover (needs Michael's credentials)

**Files:** Create `scripts/seed-viewers.mjs`. Modify `README.md`, `.firebaserc`.

- [ ] **Step 1:** Ask Michael for the items in the spec's "What Michael must provide" section, then confirm `firebase login`, `.env.local` and `firebase functions:secrets:set MAPS_SERVER_KEY`.
- [ ] **Step 2:** Run `node scripts/seed-viewers.mjs`. It idempotently creates the viewers `mkoichu@gmail.com` and `lkoichu@gmail.com` (the admin is implicit).
- [ ] **Step 3:** Run `npm run build && firebase deploy`. Before deploying, confirm with Michael, because this publishes to the internet.
- [ ] **Step 4: Manual check on real devices:**
  - Michael's phone joins via a WhatsApp link, installs OwnTracks, and taps Connect;
  - the marker and clock hand move on desktop within seconds;
  - "Stop sharing" works;
  - the PWA installs on a phone and the desktop;
  - a non-allowlisted Gmail is refused.

  Fix the OwnTracks config field names if the import fails.
- [ ] **Step 5:** Update `README.md` with grandparent install steps in RU and EN (with screenshots), how to add or remove viewers, how to run `npm run regression`, and a note on costs and the budget alert.
- [ ] **Step 6: Commit** `docs: deployment and family handover guide`, then push.
