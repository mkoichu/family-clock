# Testing

**Run everything:** `npm run regression`. It runs all three suites, keeps going if one fails, and writes one HTML report to `reports/latest.html`. A timestamped copy goes to `reports/regression-YYYYMMDD-HHmmss.html`. The exit code is non-zero if any test failed or any suite could not run.

| Suite                   | Command                  | Picks up                                                                                                                     | Needs                                    |
| ----------------------- | ------------------------ | ---------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------- |
| Unit & components       | `npm test`               | `packages/shared/src/**/*.test.ts`, `functions/src/**/*.test.ts`, `apps/web/src/**/*.test.{ts,tsx}`, `scripts/**/*.test.mjs` | nothing                                  |
| Rules & Cloud Functions | `npm run test:emulators` | `tests/emulators/**/*.test.ts`                                                                                               | Java 21 (Firebase emulators)             |
| End-to-end              | `npm run e2e`            | `tests/e2e/*.spec.ts` (desktop Chrome, Pixel 7, iPhone 15 Safari engine)                                                     | `npx playwright install chromium webkit` |

**Adding a test:** put a file that matches one of the patterns above next to the code it tests. It is picked up and reported automatically, with nothing to register.

**Screenshots for visual review:** `SCREENSHOTS=1 npm run e2e` writes `reports/screenshots/*.png`.

**CI:** every push runs lint, typecheck and `npm run regression`. The HTML report is uploaded as the `regression-report` artifact, even when the run fails.

`reports/` is gitignored.
