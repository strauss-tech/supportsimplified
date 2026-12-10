# Northbridge support — local testing

## Admin management

Admins can create manager accounts with one-time-displayed temporary passwords. Managers can manage chats but cannot change admin settings or create accounts. Admins can choose which manager email addresses receive notifications. The inbox and settings adapt to mobile, tablet and desktop viewports. Customers can change their password after signing in. Automatic replies are labelled and sent once per new/reopened conversation, including when staff are offline.

Email delivery requires configuring a sender mailbox; see [email setup](docs/email-setup.md). Admins can enable notifications globally and select manager recipients individually. SMTP credentials remain in Supabase Edge secrets, not GitHub or Hostinger browser assets.

## Hostinger GitHub deployment

Use build command `npm run build`, start command `npm start`, and project root `.`. The server uses Hostinger's `PORT` and binds to `0.0.0.0`. Startup does not need build dependencies or `.env.local`.

`public-config.json` contains only the browser-safe Supabase URL and publishable key. Hostinger environment variables `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` override these defaults. Private credentials remain excluded from Git and HTTP responses. Run `node scripts/test-hosting.mjs` to verify production-style startup.

The local website now uses the hosted Supabase project for real accounts and persistent chat. GitHub has not been updated.

## Run

Node.js 18+:

```sh
npm install
npm run dev
```

The build bundles the official Supabase client. `.env.local` supplies the publishable project configuration; it is excluded from Git.

- Homepage: http://127.0.0.1:3000/
- Customer chat: http://127.0.0.1:3000/support
- Staff inbox: http://127.0.0.1:3000/admin

Guests receive an anonymous Supabase session. Email/password signup converts the current guest account and keeps its conversation. Sign-in opens the signed-in account's conversation; existing guest chats are not merged into another account by email. Email confirmation is disabled as requested.

The staff inbox requires a signed-in account whose user ID exists in `support_staff`. Customer and staff sessions use separate browser storage keys so both can be tested in one browser. Customers cannot grant themselves staff access. Staff membership is assigned through authorized project administration, never automatically from an unverified email.

Chat messages and status refresh every 2.5 seconds while the tab is visible. This initial version keeps one conversation per customer. Tracklify is not connected. Rate limiting, recovery-email delivery, larger inbox pagination and deployment hardening remain future work before public launch.

The initial admin credentials are in `.admin-setup.txt`, ignored by Git and not served by the web server. Use Change password after signing in. The database stores no plaintext passwords; Supabase Auth handles passwords and sessions.

## Database and checks

The versioned migration in `supabase/migrations/` installs conversation/message tables, Row Level Security, server-derived sender identities and staff membership checks. Local configuration is linked to the supplied hosted project. Do not reset that database.

The latest manager-account migration promotes existing staff to admins, allows admins to create chat-only managers and restricts administrative settings to admins. Apply new migrations to the hosted Supabase project before deploying the matching application and Edge Functions.

```sh
npm run check
node scripts/check-supabase.mjs
```

`scripts/test-chat.mjs` creates disposable users and checks guest conversion, login, message persistence and customer isolation. `scripts/test-admin.mjs` uses the ignored initial admin credentials to check replies and status updates against those test conversations. Clean up only the recorded disposable users after a test run.

The public server uses an explicit file allowlist. Supabase credentials with administrative privileges are never shipped to the browser. Nunito Sans is distributed under `assets/OFL.txt`. Reference photographs are retained from the requested Brink's-inspired shell; replace or license reference imagery before public publication. Northbridge is not affiliated with Brink's.
