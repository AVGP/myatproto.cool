# myatproto.cool

Client-side web app (vanilla JS, CSS, no build step) that scores an ATProto / Bluesky handle or DID from 0 to 100 by mixing a Bluesky activity score (0–100) and an ATProto activity score (0–100) 50/50. 

Assigns a level (Grasshopper to Space Goose) and achievements, and lets users store the result in their PDS under `cool.myatproto.actor`.

Kind of a tribute to cred.blue, which is defunct right now.

## Structure

- `index.html`, `styles.css` — App shell, analog SVG gauges, modals, light/dark themes.
- `js/app.js` — Entry point, `?actor=` URL state, OAuth callback handling, service worker registration.
- `js/api.js` — Client-side fetcher for `public.api.bsky.app`, `plc.directory` / `did:web`, and the account's PDS (`describeRepo`, `listRecords`, `getRecord`).
- `js/scoring.js` — Computes Bluesky (6 factors, 100 pts), ATProto (6 factors, 100 pts), 50/50 overall score, and protocol balance.
- `js/levels.js` — 10 score-band levels, inline SVG mascots, achievement evaluation, and `cool.myatproto.actor` record builder.
- `js/atproto-apps.js` — Maps ATProto lexicon NSID prefixes to app names and selects non-Bluesky collections to sample.
- `js/pds-store.js` — Writes `cool.myatproto.actor/self` via ATProto OAuth (Web Crypto ES256 DPoP + PKCE + PAR) or a one-shot App Password session (`createSession` -> `putRecord` -> `deleteSession`).
- `js/ui.js` — DOM rendering (no `innerHTML` on untrusted data), gauge updates, validation, dialogs, and toasts.
- `js/storage.js` — `localStorage` cache of recent reports (max 12) and theme override.
- `js/format.js` — Handle/DID normalization, URL validation, CDN thumbnail rewriting, and `Temporal`/`Intl` duration formatting.
- `sw.js`, `manifest.webmanifest`, `icons/` — PWA manifest, icons, and offline service worker.
- `lexicons/cool/myatproto/actor.json` — ATProto lexicon schema (`key: "literal:self"`).
- `client-metadata.json` — OAuth client metadata for HTTPS deployments.
- `tests/scoring.test.mjs` — Unit tests (`node:test`).

## Architecture

No backend. Everything runs in the browser:

1. **Identity & data fetch (`js/api.js`)**: Resolves handle/DID via `public.api.bsky.app` and `plc.directory` (or `/.well-known/did.json` for `did:web`) to find the account's PDS, then calls `describeRepo` and `listRecords` (`app.bsky.feed.post`, `app.bsky.feed.like`, and up to 3 non-Bluesky collections) directly against the PDS to avoid large hydrated AppView payloads. Falls back to `getAuthorFeed` if a PDS blocks CORS. Fetches `cool.myatproto.actor/self` only if that collection is present in `describeRepo`.
2. **Scoring (`js/scoring.js`, `js/levels.js`)**: Pure calculation over the fetched data, yielding with `scheduler.yield()` (or `setTimeout`) to avoid long main-thread tasks. Outputs `overallScore = Math.round((blueskyScore + atprotoScore) / 2)`, level tier (1–10), and achievements.
3. **PDS write (`js/pds-store.js`)**: Writes the `cool.myatproto.actor` record at rkey `self` using either DPoP-bound OAuth tokens (ephemeral non-extractable keys in IndexedDB) or a short-lived App Password session that is deleted immediately after `putRecord`.
4. **Offline / slow-3G (`sw.js`, `js/storage.js`)**: Service worker precaches the app shell (`CacheFirst`), uses `NetworkFirst` for HTML navigations, and bounded `StaleWhileRevalidate` for public ATProto GET endpoints and 2–3 KB WebP/JPEG avatar thumbnails. Recent reports in `localStorage` remain readable offline.

## Run & Test

```sh
python3 -m http.server 8080 --bind 127.0.0.1
node --test tests/scoring.test.mjs
```

Alternatively use npx:

```sh
npx -y serve -p 8080
```