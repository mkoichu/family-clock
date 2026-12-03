# Family Clock

A magical, grandparent-friendly PWA (Russian / English) that shows where family members are, as a
**List**, a **Map** and a **Clock**. Family members share their location with the free
[OwnTracks](https://owntracks.org) app; the backend is Firebase.

**App:** https://family-clock-71a68.web.app

<p>
  <img src="docs/images/list.png" width="200" alt="List">
  <img src="docs/images/clock.png" width="200" alt="Clock">
  <img src="docs/images/join.png" width="200" alt="Invite page">
</p>

---

## 🇷🇺 Для Любочки и дедушки

1. Откройте **https://family-clock-71a68.web.app** и нажмите **«Войти через Google»**.
   Вход запоминается: снова входить не нужно, пока вы сами не нажмёте «Выйти» в настройках (⚙️).
2. Поставьте приложение на экран, чтобы открывать его одним нажатием:
   - **Компьютер (Chrome):** значок «Установить» справа в адресной строке → «Установить».
   - **Android (Chrome):** меню ⋮ → «Добавить на главный экран».
   - **iPhone (Safari):** кнопка «Поделиться» → «На экран „Домой“».
3. Внизу три вкладки: **Часы**, **Список**, **Карта**. Нажмите на человека, чтобы изменить имя,
   телефон, фото или адреса «Дом» и «Работа». На часах кнопки **📍 Места** (дом, работа, ваши места)
   и **🌍 Адреса** (страна, город, место). **📍 Места** вверху — добавить особое место.
4. **Пригласить родственника:** вкладка «Список» → «Пригласить» → имя → отправьте ссылку
   через Gmail, WhatsApp или скопируйте её.

## 🇬🇧 For Lubochka and grandpa

1. Open **https://family-clock-71a68.web.app** and tap **"Sign in with Google"**.
   You stay signed in until you tap "Sign out" in Settings (⚙️).
2. Put the app on your screen:
   - **Computer (Chrome):** the "Install" icon at the right of the address bar → "Install".
   - **Android (Chrome):** menu ⋮ → "Add to Home screen".
   - **iPhone (Safari):** Share → "Add to Home Screen".
3. Three tabs at the bottom: **Clock**, **List**, **Map**. Tap a person to change their name,
   phone, photo, or Home and Work addresses. On the clock, **📍 Places** shows home, work and your
   special places; **🌍 Addresses** shows country, city and place. **📍 Places** at the top adds a special place.
4. **Invite a relative:** List → "Invite" → name → send the link by Gmail or WhatsApp, or copy it.

## For invited family members

Open the link you received and tap **Join** («Присоединиться»). Then:

1. Install **OwnTracks** (the button opens the App Store or Google Play).
2. **Android only, once:** open OwnTracks, go through the welcome screens, then
   ☰ → Preferences → Remote Control → turn on **Allow external configuration** → ENABLE.
   (OwnTracks for Android refuses setup links until this is on.)
3. Tap **Connect** («Подключить»). OwnTracks shows the settings: tap **Apply** at the bottom
   (older versions: ✓ at the top right).
4. When asked, allow location **"Always"** / "Allow all the time".
5. Go back to the invitation page: within a minute it shows **✅ It works!** If it keeps waiting, open
   "Did the Connect button not work?" there and type the three settings into OwnTracks by hand.

To stop sharing at any time, open the same link and tap **Stop sharing** («Прекратить отслеживание»).

---

## Admin (michaelkoichu@gmail.com)

- **Who can open the app:** Settings (⚙️) → **Who can view**. Add or remove a Gmail address.
  The admin cannot be removed. The first time, add `mkoichu@gmail.com` and `lkoichu@gmail.com` there.
- **Remove a family member:** tap them → "Remove from family". Their location and link stop working at once.
- **Someone joined but shows ❓ Unavailable:** their phone never sent a location. Ask them to open
  their link: it says what is missing and turns ✅ once it works.
- **Color:** tap a member → pick a color; it is used for their clock hand and map marker.
- **"Send the invitation again"** for someone already sharing creates a new link and disconnects their
  phone until they tap Connect again (the app asks first).

### Data, privacy and backups

- Only the **latest** position and place of each person is stored (Realtime Database, overwritten on
  every update). There is no location history anywhere, including backups.
- Firestore (family members, their links, special places, who can view) has **delete protection** and a
  **daily backup kept 14 days**. Restore: `npx firebase firestore:backups:list --project prod`, then
  `npx firebase firestore:databases:restore --backup <name> --database restored --project prod`.
- App updates never touch the data, and phones report to `/api/owntracks` on the app's own address,
  so updating the app keeps everyone connected.

### Deploy

One-time setup:

```bash
npx firebase login --reauth
npx firebase functions:secrets:set MAPS_SERVER_KEY --project prod   # paste the server key here, never in chat or files
```

Then for every release:

```bash
npm run regression   # everything green first
npm run deploy       # build + deploy hosting, functions, rules to family-clock-71a68
```

`apps/web/.env.production.local` (gitignored) holds the public web config and the Maps browser key.
Restrict that key to `https://family-clock-71a68.web.app/*` and `https://family-clock-71a68.firebaseapp.com/*`
in Google Cloud Console → Credentials.

### Costs

Firebase Blaze bills only usage above the free tier. Thirty people sharing location stay
well inside it, so the expected bill is **$0**. Keep the **$1 budget alert** in Google Cloud
Billing so any surprise shows up at once.

---

## Development

Prerequisites: Node.js ≥ 22, Java ≥ 21 (`brew install --cask temurin@21`) for the Firebase emulators.

```bash
npm install
npm run dev            # emulators + web app on http://localhost:5173 (stub map)
```

| Command                              | What it does                                                   |
| ------------------------------------ | -------------------------------------------------------------- |
| `npm test`                           | Unit and component tests                                       |
| `npm run test:emulators`             | Security rules and functions tests against the emulators       |
| `npm run e2e`                        | End-to-end browser tests                                       |
| `npm run regression`                 | Everything above, plus an HTML report in `reports/latest.html` |
| `npm run lint` / `npm run typecheck` | Static checks                                                  |
| `npm run deploy`                     | Build and deploy to Firebase                                   |

More: [docs/TESTING.md](docs/TESTING.md) · design: [docs/superpowers/specs/2026-12-02-family-clock-design.md](docs/superpowers/specs/2026-12-02-family-clock-design.md)
