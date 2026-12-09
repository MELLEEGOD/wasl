# Wasl · وَصْل

A bilingual, offline-first community PWA for **Tatweer Hackathon Edition 2, Al Dhafra — Track 2: Community**. Wasl connects visitors to oasis growers, traditional makers and youth storytellers, then keeps that connection in a private device-local passport.

## Run locally

Use Node.js 22.12+ (validated with Node 26.7) and npm.

```sh
npm ci
npm run dev
```

For the complete offline experience, use the production build:

```sh
npm run build
npm run preview
```

Open the printed localhost URL. Wait for **Offline cache ready** before disconnecting or reloading offline. Service workers run in production preview, not Vite development. Deploy `dist/` at the origin root on static HTTPS hosting. Two physical phones require an HTTPS origin; ordinary LAN HTTP does not provide the secure context required for Web Crypto, camera and service workers. No environment variables, accounts, database or API keys are required. `.env` and `.env.*` are ignored by Git.

Screens have shareable hash URLs: `/#/explore`, `/#/passport`, `/#/impact` and `/#/host/sadu` (or another producer ID). Refresh and browser Back/Forward retain the destination, including offline after caching. These links need no server rewrite rules. Sharing a passport URL shares the screen only; certificates remain private to each device. Unknown destinations safely open Explore.

Leaflet and QR libraries load when their features are used. The production build injects every generated asset into the service worker's offline cache and includes its contents in the cache version. **Offline cache ready** means those deferred features are cached too, even if they have never been opened online. This reduces startup JavaScript execution; the complete offline installation still downloads all feature libraries and local fonts.

Each screen has a page-level heading and localized title/description metadata. Static HTML supplies a truthful English demonstration description and text preview metadata before JavaScript runs. Hash screens share that initial HTML; these changes do not create separately indexed server pages. Canonical URLs, social image URLs and external crawler previews need a real deployment origin and remain deployment follow-up work.

## A five-minute judge walkthrough

1. Explore the Liwa Crescent. Select a zone to see the bundled route from Moreeb. Filter the ten community profiles, or open a profile's host QR.
2. Expand **Judge & Demo Control Panel** in the footer. Trigger the Moreeb surge; quiet outer zones gain 1.5×–3.0× rewards and high-impact detour labels.
3. Enter Host mode, choose Dabbas Oasis Farm and simulate a visitor handshake. Alternatively, scan its phone display with another device or upload a live QR image through My passport.
4. Collect Khalas Palm Garden during the surge. These two distinct boosted off-hub date farms unlock the February–April return pass. Two visits reach Oasis Explorer; five reach Al Dhafra Patron.
5. Download a giftable PNG origin card, then upload that PNG to the scanner. Its embedded verification QR checks the certificate's hash without granting a visit reward. Compose a reorder inquiry and choose Abu Dhabi or Dubai.
6. Scan Qutuf Heritage Trail. Read or listen for 60 seconds, then answer the daily riddle in English or Arabic. Palm and Al Sadu riddles alternate by UAE date; each host can earn one local story credit per day.
7. Inspect Community impact and download the aggregate CSV/JSON. Switch to Arabic, then disconnect and reload. The passport, host QR, scanner, routes and card downloads continue working.

The footer's offline switch simulates the app's offline UI. The browser suite separately uses real `context.setOffline(true)` and reloads the cached production shell. The demo reset requires an explicit confirmation and removes only Wasl passport/demo state; it preserves language preference and the installed app cache.

On a saved certificate, **Download origin card** creates a PNG. **Prepare to share** builds the card, then **Share card** opens the device's native share sheet from a fresh click. Closing the sheet keeps the card ready for retry or download. Browsers without file sharing download the PNG instead. Preparation feedback appears beside the certificate; leaving Passport or switching language cancels any pending export from that context.

The scanner shows camera-opening, image-reading and verification feedback. **Cancel scan** stops a pending camera/image request; **Stop camera** releases the active stream. Choosing another image or using manual verification replaces earlier unverified input. Once a decoded code enters verification, scan controls wait for its save/check to finish. File-size, unreadable-image, missing-QR and camera-access errors offer separate recovery instructions. Images stay on the device; the 12 MB file limit and 1400px decoding canvas do not guarantee a bound on the browser's initial bitmap allocation.

In the optional street map, traffic and language updates preserve your viewport and focused marker. Zone labels and producer pins work with the keyboard; Enter or Space on a producer opens its host screen, and focusing an off-screen pin brings it into view. Reduced-motion preferences disable animated map focus/zoom and drag inertia. Tile failure returns to the bundled schematic while retaining the selected destination and route.

Community impact distinguishes an empty ledger from a real 0% off-hub share. Once visits exist, it shows their exact hub/off-hub counts alongside the rounded percentage. Certificates, inquiry handoffs and story credits/hours have inline explanations. These are local demonstration totals; exports retain the same five-zone aggregate CSV/JSON contract and report download failures without changing saved data.

The Explore directory searches bundled host and oasis names in either English or Arabic, combined with the category selector. It tolerates vowel marks, tatweel and common name punctuation. Live counts describe the matches, and reset restores all profiles and keyboard focus. Query/category remain in the current app session when opening a host and returning or changing language; they are not persisted across reloads or sent over the network.

Reorder inquiries and heritage stories open as native modal dialogs. Background content is inert while they are open; Close remains reachable above independently scrollable content. Escape closes the dialog and returns focus to its invoker, or to the main landmark for an automatically opened story. Heritage answers support Enter after the required minute, show saving/error feedback inside the dialog and keep the same storage-lock and daily credit rules.

Heritage audio reads the same full story and daily riddle shown on screen. It starts only on request, offers Stop and replay, and reports preparation, playback, completion or failure in English and Arabic. Closing the story or changing its language/daily riddle cancels its active narration. Voice support and offline availability depend on the browser/device; the complete text and challenge remain usable when speech is unavailable. Listening never bypasses the one-minute challenge gate.

Feedback stays visible until you dismiss it or leave its screen. Save failures remain across navigation and language changes until dismissed or a later passport save succeeds; unrelated scan results cannot overwrite them. New messages scroll into view without taking focus, except while a native modal owns the foreground. Persistent polite/assertive live regions distinguish routine feedback from errors, including repeated identical results. Dismissing a message returns focus to the main landmark. Messages are not stored or timed out.

Host mode explicitly shows whether its QR is preparing, ready or unavailable. Host changes and renewal hide the previous image until the matching code is ready; failures offer retry. The countdown describes the next automatic refresh, and returning to the tab rechecks the current time. The demo visit submits the displayed payload, locks duplicate submissions while its save is pending and remains distinct from a visitor scanning on their own phone. On mobile, profile selection and the QR handoff precede the longer host details.

The status bar reports offline readiness once the installed service worker controls the page. If setup fails, reconnect and use **Retry offline setup**. When an update is ready, close all Wasl tabs and reopen the app to switch versions. Open tabs keep their current cache until the replacement activates.

Reset opens a native confirmation that lists the saved passport/history and demo settings it will erase. Close, Escape and **Keep my passport** cancel before confirmation. Once confirmed, the dialog waits for already accepted scans, resets through the existing storage lock and shows a completion receipt; closing is disabled while that operation is pending. Failures stay inside the dialog for retry or cancellation. Confirmed reset stops camera/unfinished scanner work and invalidates pending demo QR generation, preventing an earlier request from repopulating the reset state. Language preference and offline app files are preserved.

## Architecture

```mermaid
flowchart LR
  Host[Host phone / 30-second QR] --> Scanner[Visitor camera or image upload]
  Scanner --> Validate[Zod + offline SHA-256 checks]
  Validate --> Passport[Local passport and event ledger]
  Passport --> Cards[Canvas PNG + verification QR]
  Passport --> Reorder[Offline inquiry composer]
  Reorder -->|Visitor clicks; network required| WhatsApp[WhatsApp]
  Passport --> Rewards[Zone reward engine]
  Rewards --> Map[Bundled vector map + oasis route graph]
  Map -->|Optional network layer| OSM[Leaflet / OpenStreetMap]
  Passport --> Export[Zone aggregate CSV / JSON]
  SW[Versioned service worker cache] --> Scanner
  SW --> Map
```

| Responsibility                                    | Source                           |
| ------------------------------------------------- | -------------------------------- |
| Strict schemas and size/bounds checks             | `src/lib/schemas.ts`             |
| Ten bilingual demonstration profiles / five zones | `src/lib/data.ts`                |
| Rotating handshake and certificate digests        | `src/lib/crypto-handshake.ts`    |
| Schema-checked storage and cross-tab Web Locks    | `src/lib/storage.ts`             |
| Density multipliers / shortest oasis route        | `src/lib/load-balancer.ts`       |
| Tiers, return year and UAE daily riddle credits   | `src/lib/progression.ts`         |
| Privacy-safe local impact calculations and export | `src/lib/impact.ts`              |
| Translation dictionary with typed key parity      | `src/lib/i18n.ts`                |
| Canvas card generation and native share/download  | `src/lib/cards.ts`               |
| Visitor, host, map, scanner and organizer UI      | `src/App.tsx`, `src/components/` |
| Build-versioned offline app shell                 | `public/sw.js`, `vite.config.ts` |

React owns the current screen and language. The validated passport is the durable source for certificates, check-in/reorder/youth events and daily challenge keys. Crowd density combines labelled seeded demonstration traffic with this device's actual check-ins; refreshing does not erase the latter. Surge simulation itself is temporary. There is no central live festival telemetry.

All passport read/modify/write operations use the same origin-wide Web Lock and reread current storage before mutation. This prevents two open tabs from overwriting visits or rewarding the same batch twice. Storage events refresh the other tab. Malformed stored data is never silently overwritten during a check-in; the explicit reset can recover it. Quota failures show an error and award no phantom visit. Modern secure-context browsers with Web Crypto, Web Locks, Canvas and service workers are required.

## Offline handshake and provenance

For each host, Wasl calculates:

```text
timeBucket = floor(deviceTimeMilliseconds / 30000)
signature = SHA256(JSON.stringify({producerId, batchId, timeBucket, secretSalt}))
QR = wasl://handshake/<base64url of payload plus signature>
```

The scanner uses `jsQR` for both rear-camera frames and uploaded images. It checks a strict Zod payload, known producer/batch, the current or immediately previous bucket, and the expected digest before saving anything. Future buckets and older codes fail. Effective lifetime is 30–60 seconds depending on where in the bucket the visitor scans. A producer's batch earns one certificate and one visit reward, even across rotations and concurrent tabs.

A certificate hashes canonical ID, producer, batch, ISO timestamp, zone and earned multiplier. Its PNG contains the record's verification QR and digest, batch, date, producer and zone. Gift inspection does not mint a new visit. A changed certificate fails the original digest check.

**Trust boundary:** the requested shared-salt construction is a demonstration consistency protocol, not an asymmetric digital signature. Bundled salts and certificate hash algorithms are public. A determined user can generate a fresh valid demo code, recalculate a certificate hash, change local storage or manipulate their clock. The app cannot independently prove host identity, physical presence or agricultural origin. Production requires verified producer enrolment and private signing keys provisioned only to host devices, with public-key verification for visitors. See `DECISIONS.md`.

The first visit must finish caching before offline use; a first-ever offline installation cannot fetch the app. Offline routing uses a deliberately schematic graph of oasis connections with estimated distances. It does not provide turn-by-turn driving directions, current closures or geolocation tracking. Online map tiles can fail without interrupting bundled map routing. WhatsApp sending and online tiles need connectivity; certificates, saved reorder details, inquiry composition and gift cards do not.

## Track 2 impact model

When Moreeb reaches 80% of its seeded capacity of 100, outer zones below 50% of their capacity of 60 gain a rounded, bounded reward:

```text
multiplier = clamp(round((3 - destinationDensity × 3) × 2) / 2, 1.5, 3)
```

The central hub stays at 1×; busy destinations do not receive detour boosts. Each certificate earns `round(100 × multiplier)` points. Each completed daily heritage challenge earns another 50 points and records one minute (`1/60` hour) of youth story hosting.

The ledger displays off-hub check-ins / total check-ins, certificates, reorder handoffs and youth credits/hours. It is **device-local demonstration evidence**: off-hub share is a routing proxy, handoffs are inquiries rather than sales, and story minutes are not independently audited employment hours. CSV and JSON contain five zone aggregate rows, with no visitor IDs, producer IDs, individual timestamps, phone numbers or private payloads.

Ten illustrative profiles represent Dabbas/Khalas date farming, Sidr honey, Al Sadu, palm-frond crafts and youth heritage hosting across Moreeb, Mezaira'a, Qutuf, Tal Moreeb and Hameem. They are culturally grounded demonstration profiles, not verified or endorsed businesses. The shared placeholder WhatsApp number must be replaced with a consenting producer's real contact before real ordering. Return passes are demonstration invitations with no commercial redemption commitment; their season year is fixed by the second qualifying visit.

## Verification

```sh
npm run typecheck
npm run lint
npm run build
npm test
npx playwright install chromium
npm run e2e
npm run fixtures
```

The browser suite starts its own production preview on `127.0.0.1:4173`; keep that port free. Unit/integration tests cover crypto boundaries, schemas, rewards, routes, progression, translation parity and privacy exports. Browser tests cover EN/AR visitor/host flows, real offline reload, PNG QR upload, generated-card QR round trip, a simulated live camera stream and cleanup, daily challenge completion, cross-tab races, storage failures and map-tile failure fallback.

Axe and horizontal overflow checks run at **390×844** and **1280×800** in both directions across all four screens, a populated passport/youth story and the inquiry modal. Critical/serious accessibility violations fail the suite. Full-page screenshots and failed traces go in ignored `test-results/`; the interactive report is in `playwright-report/`. See `HANDOVER_REPORT.md` for the final verified counts and device-testing limits.

`npm run fixtures` creates three QR PNGs (valid, expired and tampered), payload metadata and 75 synthetic multi-zone check-in/reorder events in ignored `fixtures/generated/`. Generate immediately before manually scanning: the valid QR expires within 60 seconds. Browser tests generate fresh images for every scan, so they do not depend on stale fixtures. Synthetic ledger data is never silently mixed into the visitor's real local passport.

## Al Dhafra visual system — December 2026

The interface uses a shared `src/globals.css` design system and Tailwind theme tokens: limestone parchment `#F6F0E4`, deep palm `#0D3B32`, Al Sadu crimson `#9E2A2B`, saffron `#C6861A`, terracotta `#B85D3B` and charcoal `#18221F`. Darker companion text colours preserve contrast on pale surfaces. An SVG dune contour layer sits at 4% opacity.

Fraunces, Plus Jakarta Sans, IBM Plex Sans Arabic, Amiri and JetBrains Mono are self-hosted from Google Fonts with their OFL licences in `public/fonts/`. Arabic/Latin WOFF2 subsets total about 702 kB and are cached during installation. There are no runtime Google Font requests, and platform font fallbacks remain available. The build cache version includes the font stylesheet.

`AlSaduDivider` supplies reusable decorative weaving-inspired SVG strips. The interactive hero uses the existing load-balancing engine, a clearly marked sample certificate and a single selected-zone state shared with both map layers. Keyboard activation and reduced-motion preferences are supported. Passport folios and exported PNGs use the same parchment, crimson and foil-stamp vocabulary; the host terminal keeps the QR itself black on white inside a 30-segment countdown ring.

See `VISUAL_REVIEW.md` for the overhaul checklist, screenshots and final verification results.
