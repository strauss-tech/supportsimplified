# Northbridge support

A focused shipment-support homepage and chat interface for an independent customer support team. This repository is a **UI prototype**, not a production support backend.

## Run locally

Requires Node.js 18+. No dependency installation is needed.

```sh
npm run dev
```

Open http://127.0.0.1:3000. Run `npm run check` for JavaScript syntax checks.

## Included

- Support homepage: one main chat action, three help topics, sign-in entry and a short FAQ.
- `/support.html`: guest chat and optional email/password account screens.
- `/inbox.html`: team replies, search, open/resolved filters and resolve/reopen controls.
- Responsive homepage chat widget with minimize/resume and unsent topic drafts. Existing drafts are preserved.

For the chat demo, open the customer and inbox pages in separate tabs in the same browser and on the same origin. BroadcastChannel passes messages between these tabs. Messages live in memory and disappear when the customer page reloads. Account forms do not create users or save passwords. The team inbox is unrestricted because it contains only preview data; it must be protected before live data is connected.

## Supabase configuration

Copy `.env.example` to `.env.local` and provide the project URL and publishable key. The supplied project configuration is stored locally and ignored by Git. The static frontend does not consume it or connect to customer tables yet.

```sh
node scripts/check-supabase.mjs
```

This read-only check reports reachability and public authentication settings without creating users or querying customer tables. On 2026-12-10 the supplied project was reachable, email signup was enabled, email confirmation was required, and anonymous sign-in was disabled. A publishable key does not grant database migration or authentication-settings administration.

Production signup is intended to use email/password without email confirmation, as requested. Configure that alongside guest sessions and reviewed access policies when adding real auth. See [Supabase API keys](https://supabase.com/docs/guides/api/api-keys) and [password authentication](https://supabase.com/docs/guides/auth/passwords).

## Tracklify

Tracklify remains the shipment data source; Northbridge owns support conversations. There is no Tracklify API yet. The [integration design](docs/tracklify-integration.md) specifies the intended API boundary, authorization, ownership and validation checks. No simulated tracking response is presented as live data.

## Files

- `index.html`, `styles.css`, `app.js`: support homepage.
- `support.html`, `inbox.html`, `chat.js`, `chat.css`: customer and team previews.
- `support-widget.js`: embedded chat and homepage entry points.
- `server.mjs`: loopback-only static development server with an explicit public-file allowlist.
- `scripts/check-supabase.mjs`: read-only Supabase connection check.

The visual direction retains the blue palette and Nunito Sans typography of the initial reference review. Unused reference photographs remain local and are excluded from Git; the current homepage uses no reference photographs. Nunito Sans is licensed under the SIL Open Font License; see `assets/OFL.txt`. Northbridge does not represent an affiliation with Brink's.
