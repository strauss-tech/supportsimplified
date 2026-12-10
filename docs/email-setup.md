# Email alerts

Admins enable alerts in **Admin settings → Manager email notifications** and choose which manager email addresses receive them. The sending mailbox is configured separately on Supabase and is never exposed to browser code.

For a Hostinger mailbox, obtain its SMTP hostname and port from the mailbox's configuration screen. Create a local file called `.env.smtp` (already ignored by Git):

```dotenv
SMTP_HOST=your-mailbox-smtp-host
SMTP_PORT=465
SMTP_USER=your-sender@example.com
SMTP_PASS=your-mailbox-password
SMTP_FROM=your-sender@example.com
```

Use the values Hostinger shows for your mailbox. The worker supports port 465 with implicit TLS or port 587 with STARTTLS. Do not commit the file or paste its contents into chat.

From the project folder, run:

```powershell
npx supabase secrets set --env-file .env.smtp
```

Then open `/admin`, choose **Admin settings**, enable notifications and select the manager email recipients. Set the HTTPS admin inbox URL to include a useful link in the alert. The settings page shows whether sender credentials are present and the last five delivery states. Presence of credentials does not verify mailbox login; test a new customer message and confirm delivery.

Alerts are queued in Postgres and dispatched every minute. They are grouped to at most one per conversation per five minutes and contain only a conversation reference, not customer message content. Failed sends retry up to five times with increasing delays. SMTP delivery is at-least-once: a worker crash after delivery but before recording success can cause a duplicate; a stable Message-ID helps mailbox deduplication but cannot guarantee it.

The scheduled worker uses both Supabase's platform JWT verification and a separate random worker credential stored in Vault and Edge secrets. The user-management function also verifies the caller with Supabase Auth and requires a staff membership. No admin key is shipped to the frontend.

Email transport has not been verified until real sender credentials are configured. Automatic chat replies and account creation work independently of email setup.
