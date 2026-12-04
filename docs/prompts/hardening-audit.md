# Hardening audit: security, bugs, robustness, efficiency

Paste this whole file as the prompt for a fresh Claude Code session at the repo root.

---

## Role and goal

You are a senior engineer auditing **Family Clock**: a React + Vite PWA (`apps/web`), Firebase
Cloud Functions v2 on Node 22 (`functions/`), shared Zod schemas and logic (`packages/shared`),
Firestore + Realtime Database rules, and Firebase Hosting. Family members send live location
through OwnTracks to `/api/owntracks`. Viewers (Google sign-in, allowlist) see it as a list, map and clock.

The data is **live family location**. A leak to anyone outside the allowlist is the worst outcome.
Next worst: lost data, a stuck app on a grandparent's always-on screen, a surprise Google bill.

Goal: find and fix real security risks, errors and potential bugs, crash risks, memory leaks,
discrepancies between layers, dead code, duplication, architectural flaws, overly long or unreadable
functions and scripts, bad-practice code, and stability or cost problems. Leave the codebase smaller or the same size where you can. Do not add features.

## Ground rules

1. **Phase 1 is read-only.** Produce the findings report first. Change no code until I approve.
2. **Verify every finding.** Quote the file and line. Show the concrete input or state that breaks it.
   Drop anything you cannot show. Mark each finding CONFIRMED (proven by reading, test or emulator)
   or PLAUSIBLE (strong reasoning, not proven).
3. **Never touch production.** No `firebase deploy`, no `firebase ... --project prod`, no writes to the
   real project `family-clock-71a68`. Use the emulators (`npm run dev`, `npm run test:emulators`).
4. **Never ask for or print secrets.** Secrets are set by me with `firebase functions:secrets:set`.
   Do not read `functions/.secret.local` or `.env*.local` into chat.
5. **Smallest complete fix.** Fix the root cause once, in the shared code. Reuse existing helpers
   (`isSafeId`, `tokenMatches`, `hashToken`, schemas in `packages/shared/src/schemas.ts`, constants in
   `packages/shared/src/constants.ts`). No new dependency for a few lines.
6. **Every fix gets a test** in the matching suite (see `docs/TESTING.md`): rules changes get an
   emulator test in `tests/emulators/`, function changes a unit test next to the code, UI a component test.
7. **Keep behaviour the users rely on:** OwnTracks must get `200 []` for bad payloads (it retries
   non-2xx forever); only bad credentials get 401. The UI stays Russian/English and grandparent-friendly.
8. Do not commit unless I ask. Before any "done" claim, run and show:
   `npm run lint && npm run typecheck && npm test && npm run test:emulators`.
9. **No regressions. This rule outranks every fix.** A fix that changes or breaks any flow or
   pipeline listed in "Protect working flows" below is not a fix: revert it and report the row as
   skipped, with the reason. When a fix must change user-visible behaviour (e.g. revoked links can
   no longer re-activate), say so in the report and get my explicit approval for that row first.

## Protect working flows

These must work exactly as before, after every change. Read the code path of each one before
touching anything it uses.

**User flows**

- Google sign-in, stay signed in, sign-out; non-allowlisted user sees the no-access screen.
- Admin: add / remove a viewer (`ViewersPage`), see usage and costs.
- Invite: create invite, share via Gmail / WhatsApp / copy, re-invite an existing member.
- Join page (`/join/...#t=...`): info, Join, Decline, Stop sharing, "It works!" confirmation,
  manual-setup fallback, iPhone and Android setup steps, OwnTracks config link.
- OwnTracks ingest: valid post stored; bad payload `200 []`; bad credentials 401; revoked member 401.
- List, Map, Clock tabs: live updates, places / addresses modes, transit labels, stale status,
  member editor (name, phone, photo crop, colour, home, work, personal places).
- Places page: add / edit / delete place, emoji search, photo; family radius in Settings.
- Settings: language switch (ru / en), keep-awake, sign-out; PWA install and update banner; offline.

**Backend flows**

- `syncViewerMirror`, `cleanupDeletedMember`, place enrichment trigger, `usage` callable.

**Pipelines**

- `npm run dev`, `npm run build`, `npm run lint`, `npm run typecheck`, `npm test`,
  `npm run test:emulators`, `npm run e2e`, `npm run regression` (HTML report),
  `scripts/ensure-emulator-secrets.mjs`, `.github/workflows/ci.yml`.
- `npm run deploy` must still work: check only with `npm run build` and the emulators (which load
  the built functions and both rule files). Never run any `firebase deploy` command, not even
  `--dry-run`: it talks to the real project. Functions must keep the same export names and regions
  (renaming or removing an export deletes the deployed function on the next deploy). Compare
  `Object.keys` of the built `functions/lib/index.js` exports before and after.
- Hosting rewrite `/api/owntracks` still reaches `owntracks` in `europe-west1`.

**Baseline before any change.** Before Phase 2, run `npm run regression` once and save
`reports/latest.html` as `reports/baseline.html`. Record the pass / fail / skip counts per suite.
Tests already failing are pre-existing: list them, do not hide them, do not "fix" them by deleting
or loosening the test.

**Never** delete, skip (`.skip`, `.only`), or weaken an existing test to make a fix pass. Never
change a public contract (Firestore field names, RTDB paths, callable names and payloads, the
OwnTracks response, URL formats of existing invite links) without listing it as a breaking change
and getting my approval. Existing invite links already sent to family members must keep working.

## Phase 1: map the trust boundaries

Read these first, completely:

- `firestore.rules`, `database.rules.json`, `firebase.json`
- `functions/src/*.ts`, `functions/src/lib/*.ts`
- `packages/shared/src/schemas.ts`, `constants.ts`, `places.ts`, `clock.ts`, `geo.ts`
- `apps/web/src/features/auth/`, `features/data/`, `features/invite/`, `features/admin/`
- `apps/web/vite.config.ts` (PWA / service worker config), `apps/web/index.html`

Write a short table of every entry point: who can call it, what it reads, what it writes, what it
trusts. Entry points: each Firestore collection, each RTDB path, `owntracks` HTTP,
`createInvite`, `respondInvite`, `usage`, the `syncViewerMirror` / `cleanupDeletedMember` /
enrichment triggers, the join link `/join/...#t=...`, the Maps API keys.

## Phase 1, part 2: audit checklist

Work through every item. Each one is a lead to verify, not a known bug.

### A. Authorization and data exposure

- [ ] Can a signed-in Google user who is **not** on the allowlist read anything? Check every
      `match` block in both rule files, including `list` vs `get`, and the RTDB root.
- [ ] Unverified email (`email_verified == false`), or email case differences
      (`Foo@Gmail.com` vs `foo@gmail.com`): consistent everywhere? Compare `firestore.rules`
      (`email.lower()`), `isViewerEmail` in `functions/src/lib/admin.ts`, the RTDB rule and the
      client `checkAccess`.
- [ ] RTDB rule uses `auth.token.email.replace('.', ',')`; `mirrorKey` uses `replaceAll`. Confirm the
      RTDB rules `replace` replaces **all** occurrences (e.g. `first.last@gmail.com`). Prove it with an
      emulator test.
- [ ] Viewer removal: after a viewer is deleted, does RTDB access stop (mirror removed)? What if the
      trigger fails or runs out of order? Is there drift between `viewers` and `viewerMirror`?
- [ ] Admin email is hardcoded in `firestore.rules`, `database.rules.json` and `ADMIN_EMAIL`. Are all
      three identical? Add a test that fails if they diverge.
- [ ] `members` update rule: fields `email`, `phone`, `home`, `work`, `places` are allowed but their
      shape and size are not validated. Can a viewer store a huge or malformed `home`/`places` value
      that crashes every other viewer's client (bad lat/lng, wrong types, 1 MiB doc)?
- [ ] `isImage` accepts any `data:image/...` including `image/svg+xml`. Check every place an avatar or
      photo is rendered: is it only ever an `<img src>` (safe) or could it reach `innerHTML`, CSS
      `url()` or a new window?
- [ ] `places` collection: no count limit. `members` delete: any viewer can delete any member. Are
      these intended for a trusted family? Note, do not change, unless cheap.

### B. Invite and OwnTracks token flow

- [ ] `respondInvite` allows `accept` from `revoked`. A person who stopped sharing can be re-activated
      by anyone who still holds the old link. Is that intended? Compare with the JoinPage text.
- [ ] `createInvite` for an existing member rotates the token: the member's phone silently stops
      working (401 forever). Does the UI warn the viewer? Is a 401 visible anywhere?
- [ ] Token sits in the URL fragment (`#t=`). Confirm it never reaches the server, logs,
      `Referer`, analytics, the service worker cache, or error messages.
- [ ] `owntracks` handler: unauthenticated requests cost one Firestore read each (`getTokenHash`) for
      any safe-looking id. With `maxInstances: 2`, what does a flood do: cost, or blocking real
      family posts? Is there a cheap fix (e.g. reject before any read when the header is malformed or
      the body is too large)?
- [ ] Ordering: status check happens after token check. Do 401 responses for "wrong token" and
      "revoked member" look identical (no oracle)?
- [ ] Request body size limits, non-JSON bodies, arrays, `_type` other than `location`, NaN / huge
      numbers, `tst` in milliseconds instead of seconds: check `ownTracksLocationSchema`.
- [ ] `getLastTst` then `set` is not transactional. Two concurrent posts: can an older fix overwrite a
      newer one?

### C. Cloud Functions robustness and cost

- [ ] Every callable: auth check before any read; input validated with a shared Zod schema;
      errors never leak internal messages, ids or stack traces.
- [ ] `usage` callable: admin-only check holds; Cloud Monitoring errors handled; no secrets in logs.
- [ ] Enrichment (`functions/src/enrich.ts`): the Maps server key must never appear in logs or error
      text (check every `throw` and `logger` call). Throttling (`MOVE_THRESHOLD_M`,
      `MIN_INTERVAL_MS`) really bounds paid API calls per member per day: compute the worst case.
      What happens on Google API errors, quota errors, timeouts: retries forever? fetch timeout?
- [ ] Triggers are idempotent and tolerate retries, late or out-of-order events.
- [ ] `MAX_MEMBERS` race noted in a `shortcut:` comment: confirm it is still acceptable.
- [ ] Global `maxInstances`, memory, timeouts, region: consistent between `options.ts`, each function
      and `FUNCTIONS_REGION`, and the hosting rewrite region in `firebase.json`.

### D. Client stability (always-on screen)

- [ ] Listener leaks: every `onSnapshot` / `onValue` in `features/data/` unsubscribes on unmount and on
      auth change. No duplicate listeners after sign-out / sign-in.
- [ ] Long-running tab: timers (`useNow`, `startIdleUpdater`, `startSparkles`, `useWakeLock`) are
      cleared; memory does not grow over 24 h; wake lock is re-acquired after visibility change.
- [ ] Offline / reconnect / token expiry: does the app recover without a reload? What does the user
      see when Firestore or RTDB permission is denied mid-session (viewer removed)?
- [ ] Bad data from the database (missing fields, `null` location, stale `tst`, unknown member id in
      `locations`): every render path tolerates it. No crash, no blank screen.
- [ ] Service worker update (`UpdateBanner`): a broken deploy cannot leave users stuck on an old
      version. `sw.js` has `no-cache` (good): check `index.html` too.
- [ ] Map: uncommitted changes in `apps/web/src/features/map/GoogleMapView.tsx` and `markerRing.ts`
      exist. Review them as part of this audit.
- [ ] Error boundaries: one exists around each tab, so one bad member does not blank the app.

### D2. Memory leaks (the app runs for days on one screen)

Check each by reading, then prove the suspicious ones by measuring.

- [ ] Every `useEffect` that subscribes, starts a timer, adds an event listener (`window`,
      `document`, `visibilitychange`, `resize`, `online`/`offline`, media queries) or opens a
      `requestAnimationFrame` loop returns a cleanup that undoes **exactly** that. Grep:
      `addEventListener`, `setInterval`, `setTimeout`, `requestAnimationFrame`, `onSnapshot`,
      `onValue`, `onAuthStateChanged`, `matchMedia`, `ResizeObserver`, `IntersectionObserver`.
- [ ] Effects whose dependency array changes often (e.g. on every `useNow` tick or every location
      update) do not re-subscribe each time. Count subscriptions after 10 minutes vs. after 1.
- [ ] Google Maps (`GoogleMapView.tsx`, `markerRing.ts`): markers, overlays, info windows and
      `google.maps.event` listeners are removed (`setMap(null)`, `removeListener`) when a member
      moves, disappears or the map unmounts. Markers are reused, not re-created on each fix.
      Switching tabs Map to Clock and back many times does not stack map instances.
- [ ] Sparkles / animations (`startSparkles`): DOM nodes or canvas particles are removed, not only
      hidden; the loop stops when the tab is hidden.
- [ ] Images: avatar / place photo data URIs are not re-decoded or duplicated into new strings on
      every render; any `URL.createObjectURL` has a matching `revokeObjectURL` (AvatarCropper,
      resizeAvatar).
- [ ] Unbounded arrays or Maps in module scope or state (history of locations, caches,
      geocode suggestion caches in `useAddressSuggest`): each has a cap or is cleared.
- [ ] Async results after unmount: fetches and callable calls ignore or abort their result when the
      component is gone (`AbortController` or a `live` flag), so closures do not pin old trees.
- [ ] Service worker / Workbox: runtime caches have `maxEntries` / `maxAgeSeconds`; no unbounded
      cache of map tiles or API responses.
- [ ] Cloud Functions: no module-level arrays, Maps or listeners that grow across invocations
      (instances are reused). No RTDB `.on()` listeners left open inside a function.

**Measure, do not guess.** Write a throwaway Playwright script (in the scratchpad, not the repo)
against `npm run dev` with the emulators: sign in, open each tab, cycle tabs 50 times, push fake
OwnTracks fixes for 3 members every second for 10 minutes. Record
`performance.memory.usedJSHeapSize` (Chromium) after forced GC (`--js-flags=--expose-gc`), the DOM
node count (`document.getElementsByTagName('*').length`) and the listener count via CDP
`DOMDebugger.getEventListeners` on `window` and `document`, every minute. Steady growth after
warm-up = leak; find it with two heap snapshots (CDP `HeapProfiler`) and compare retained objects.
Report the numbers in the findings table. If a leak is fixed, add a component test that mounts and
unmounts the component and asserts all listeners and timers are gone
(`vi.useFakeTimers()` + `vi.getTimerCount() === 0`, spies on `addEventListener`/`removeEventListener`).

### E. Hosting, keys and supply chain

- [ ] `firebase.json` hosting has no security headers. Propose a minimal set that will not break Google
      Maps, Firebase Auth popup/redirect or the PWA: `Content-Security-Policy` (test carefully),
      `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer` (protects the join link),
      `Permissions-Policy`, `frame-ancestors 'none'`. Verify in the emulator and e2e before proposing.
- [ ] Browser Maps API key: list which APIs it is used for. Write the HTTP-referrer and API
      restrictions I must set in Google Cloud Console (you cannot check them; I will).
- [ ] Firebase App Check: not used. Assess value vs. effort for `owntracks` (cannot use App Check:
      OwnTracks is a third-party client) and the callables. Recommend, do not implement.
- [ ] `npm audit --omit=dev` in each workspace. Report only reachable, real issues.
- [ ] `.gitignore` covers `*-debug.log`, `.secret.local`, `.env*.local`; run
      `git log --all -p -S "AIza" --oneline | head` and similar to check no secret was ever committed.

### F. Discrepancies between layers

- [ ] Every limit exists once: compare rules vs Zod schemas vs UI `maxLength` for names (60 / 40),
      place icon, image size (140 000), radius (30 to 5000), places per member (10), `MAX_MEMBERS`.
- [ ] Field names and types match between `packages/shared/src/types.ts`, the rules, the functions and
      the client repos (`membersRepo`, `placesRepo`, `settingsRepo`).
- [ ] Legacy fields (`radiusM` per place) still read anywhere? Dead code paths?
- [ ] i18n: every user-visible string exists in both Russian and English.
- [ ] Docs (`README.md`, `docs/stack-and-architecture.html`) match the code.

### H. Code quality: errors, dead code, duplication, architecture, crash risks

Sweep **every** source file in `apps/web/src`, `functions/src`, `packages/shared/src` and `scripts/`,
not only the files named above. Run the tools below with `npx` for the audit only; do not add them to
any `package.json`.

- [ ] **Errors and potential bugs:** off-by-one, wrong comparison (`<` vs `<=`), seconds vs
      milliseconds (`tst` is seconds, `Date.now()` is ms), time zones, `NaN` / `undefined` reaching
      math or rendering, floating promises (no `await`, no `.catch`), `async` in `forEach`, stale
      closures in hooks, missing `useEffect` dependencies, state updates after unmount, race
      conditions between two listeners, wrong `key` props in lists.
- [ ] **Crash risks:** non-null assertions (`!`) and `as` casts on data from the database, network,
      URL or `localStorage`; `JSON.parse` without `try`; array index `[0]` without a length check;
      unhandled promise rejections; thrown errors with no error boundary above them; division by
      zero; recursion without a bound. Grep `!\.`, `!)`, ` as `, `JSON.parse`, `[0]`.
- [ ] **Dead code:** unused exports, files, components, i18n keys, CSS classes, constants, schema
      fields, legacy branches, and functions only reached from tests.
      `npx knip` (or `npx ts-prune`) plus a grep for each hit to confirm it is really unused.
- [ ] **Duplication:** the same logic in two places (e.g. web and functions, two components, two
      repos). `npx jscpd apps/web/src functions/src packages/shared/src --min-lines 6`. Anything used on
      both client and server belongs in `packages/shared`.
- [ ] **Too long or unreadable code:** functions over ~50 lines, components over ~200 lines, nesting
      deeper than 3, more than ~5 parameters, boolean-flag parameters, unclear names, magic numbers
      without a named constant. List the worst 10 with line counts
      (`npx eslint . --rule '{"complexity":["warn",10],"max-lines-per-function":["warn",60],"max-depth":["warn",3]}'`).
      Propose a split only where it clearly helps a reader; do not refactor for its own sake.
- [ ] **Architectural flaws:** business logic inside UI components instead of `packages/shared` or the
      data layer; components calling Firestore/RTDB directly instead of the repos in `features/data/`;
      circular imports (`npx madge --circular --extensions ts,tsx apps/web/src functions/src`); the
      same fact stored in two places that can drift (e.g. `viewers` vs `viewerMirror`, per-place
      `radiusM` vs `settings/family`); client trusting data that only the rules or functions should
      decide; a feature folder that reaches into another feature's internals.
- [ ] **Bad practice:** `any`, `@ts-ignore` / `@ts-expect-error`, `eslint-disable` comments (each
      needs a reason), `console.log` left in, swallowed errors (`catch {}` with no reason comment),
      `dangerouslySetInnerHTML`, string-built URLs or queries without encoding
      (`encodeURIComponent`), secrets or emails hardcoded outside the known `ADMIN_EMAIL` places,
      mutation of props or state, side effects during render, outdated `shortcut:` comments whose
      limit is now reached.
- [ ] **Scripts and config:** `scripts/**/*.mjs`, `vite.config.ts`, `eslint.config.js`,
      `.github/workflows/ci.yml`: unpinned actions, missing error exit codes, dead scripts in
      `package.json`, CI steps that can pass while a suite silently did not run.

### G. Tests

- [ ] Rules tests cover: non-viewer denied on every path, unverified email denied, admin cannot be
      removed, each field validator rejects bad input, RTDB email with several dots.
- [ ] Function tests cover every branch of `handleOwnTracks`, `respondInvite` transitions, rotation.
- [ ] List risky code with no test at all.

## Phase 1 output: the report

Write `reports/hardening-audit.md` (gitignored) and show a summary in chat. One row per finding,
ranked most severe first:

| # | Severity | Area | File:line | What breaks (concrete scenario) | Fix (one line) | Size | Status |

Area is one of: security, bug, crash, memory-leak, discrepancy, dead-code, duplication,
architecture, readability, bad-practice, cost, test-gap.

Severity: **critical** (leak of location / auth bypass), **high** (data loss, crash, app stuck,
memory leak that grows over hours, cost blowout), **medium** (wrong behaviour users notice),
**low** (hardening, discrepancy, dead code, duplication, readability, bad practice), **nit**.
Do not let low-severity cleanup bury the real problems: put cleanup rows in a separate table after
the main one.
Size: S (< 20 lines), M, L. Then a short list of things that are fine and why, so I know they were
checked. Then the console tasks only I can do (key restrictions, budget alerts, etc.).

Stop there and wait for my approval of which rows to fix.

## Phase 2: fix (after approval)

For each approved row, in severity order:

1. Name which flows and pipelines from "Protect working flows" the fix touches.
2. Write the failing test first. Run it. Show it fail. If the touched flow has no test yet, first add
   a test that pins its current behaviour and passes, so a regression would show.
3. Make the smallest fix at the root cause. Grep all callers first.
4. Run the new test plus the suites that cover the touched flows. Show them pass.
5. Keep each fix independent and small, so any one can be reverted alone. Deletions of dead code and
   refactors go last, after all bug and security fixes pass, one row at a time.
6. After all fixes run the full `npm run regression` and `npm run build`. Compare with
   `reports/baseline.html`: no test that passed before may fail now, and the counts may only grow.
   Show the comparison.
7. For any UI, hosting header, service worker or Maps change: run `npm run e2e`, then start
   `npm run dev` and click through the touched user flows on desktop and a mobile viewport
   (Playwright with Pixel 7 and iPhone 15 profiles). Report what you checked.
8. Update the report: each row marked fixed / skipped (why) / no change needed, and list every
   user-visible behaviour change.

End with: what you did not check, and any risk I must act on myself.
