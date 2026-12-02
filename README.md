# Family Clock

A magical, grandparent-friendly PWA (Russian / English) that shows where family members are, as a
**List**, a **Map** and a **Clock**. Family members share their location with the free
[OwnTracks](https://owntracks.org) app; the backend is Firebase.

Design: [docs/superpowers/specs/2026-12-02-family-clock-design.md](docs/superpowers/specs/2026-12-02-family-clock-design.md)

## Prerequisites

- Node.js ≥ 22
- Java ≥ 21 (for the Firebase emulators): `brew install --cask temurin@21`
- Firebase CLI comes with `npm install` (`npx firebase`)

## Getting started

```bash
npm install
cp apps/web/.env.example apps/web/.env.local
npm run dev            # emulators + web app on http://localhost:5173
```

## Scripts

| Command                              | What it does                                                   |
| ------------------------------------ | -------------------------------------------------------------- |
| `npm test`                           | Unit and component tests                                       |
| `npm run test:emulators`             | Security rules and functions tests against the emulators       |
| `npm run e2e`                        | End-to-end browser tests                                       |
| `npm run regression`                 | Everything above, plus an HTML report in `reports/latest.html` |
| `npm run lint` / `npm run typecheck` | Static checks                                                  |
| `npm run deploy`                     | Build and deploy to Firebase                                   |
