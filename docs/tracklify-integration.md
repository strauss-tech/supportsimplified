# Northbridge and Tracklify

Status: proposed production design. Tracklify does not have an API yet. No tracking connection is implemented in this UI preview.

## Separate products and ownership

Northbridge is an independent support contractor. It owns support conversations, staff membership, assignments and internal notes. Tracklify remains the source of truth for shipments, tracking events, delivery estimates and exceptions. The products can be deployed independently.

Use Next.js with TypeScript for the production Northbridge application, with Supabase Auth, Postgres and Realtime for support data. Preserve the approved interface during migration. Replace the preview's in-memory BroadcastChannel transport rather than extending it into a production backend.

## API boundary

The Northbridge server calls a versioned Tracklify HTTP API using a narrowly scoped server credential. Credentials stay outside browser code. Agree and publish an OpenAPI contract after inspecting Tracklify's data model; generate and validate types against that contract.

Initial read-only capabilities:

- Resolve a shipment within the contracted organization and authorized customer context.
- Fetch current status, latest estimate, carrier, exceptions and an ordered tracking timeline.
- Fetch approved support guidance for an exception or delivery status, where available.

Each request must check staff membership, organization scope and access to the associated support conversation. Tracklify must enforce its own organization scope too. A tracking number or unverified email alone must not unlock private customer details. Decide the proof of shipment ownership with Tracklify before exposing shipment details to guests.

Return only fields needed for support. Include stable shipment/event IDs and timestamps; distinguish carrier event time from the time Northbridge fetched the data. Show freshness and unavailable states in the staff inbox. Do not fabricate tracking events when Tracklify is unavailable. Fetch lazily on opening a relevant conversation, use bounded timeouts, and retry only safe requests with backoff.

Start with request/response. Add signed webhooks when updates need to arrive automatically: verify signature and timestamp, reject replays, deduplicate by event ID and process retried or out-of-order events safely. Avoid shared privileged database access between products.

## Support data and access

Version database migrations alongside the application. Model organizations, staff memberships, conversations, messages, internal notes and shipment links explicitly. Apply Row Level Security to every customer-facing table and private Realtime channel. Derive sender identity on the server; never trust a browser-provided staff role or organization ID. Keep internal notes separate from customer-visible messages.

Guest access needs a durable authenticated anonymous session before a conversation is created. Email/password signup should retain ownership of that session's conversation; it must not merge another person's conversations by matching an email. Existing-account linking requires successful authentication. Customer signup can omit email confirmation as requested, while the application treats the email as unverified. Staff access needs a separately administered membership.

The current Supabase project has email confirmation enabled and anonymous sign-in disabled (read-only check, 2026-12-10). Configure these intentionally when implementing real auth. The supplied publishable key cannot manage these settings or apply database migrations. Use authorized Supabase project access for setup; never place a service-role key in NEXT_PUBLIC variables.

## Acceptance checks before production

- Customer A cannot read or modify customer B's conversations, messages or shipments.
- Staff cannot access organizations outside their membership; customers cannot set staff roles or read internal notes.
- Guest-to-account conversion retains only the owned conversation; failed login exposes nothing.
- Concurrent replies and retries do not duplicate messages; reconnect restores history correctly.
- Tracklify contract tests cover success, missing shipment, forbidden access, stale data, timeouts and malformed responses.
- Tracklify outage leaves support chat usable and clearly marks tracking information unavailable or stale.
- Logs redact credentials and personal details; privileged reads have an audit trail.

## Next inputs

The Tracklify repository will establish the actual schema and ownership rules. Authorized Supabase management access is needed to apply reviewed migrations and authentication settings. Neither is replaced by a UI mock or a guessed API endpoint.
