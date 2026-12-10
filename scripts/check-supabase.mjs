// Read-only connectivity check. Does not create users or access customer tables.
import { readFile } from 'node:fs/promises';
const source = await readFile(new URL('../.env.local', import.meta.url), 'utf8');
const config = Object.fromEntries(source.split(/\r?\n/).filter(line => line.trim() && !line.startsWith('#')).map(line => {
  const split = line.indexOf('=');
  return [line.slice(0, split).trim(), line.slice(split + 1).trim()];
}));
try {
  const response = await fetch(new URL('/auth/v1/settings', config.NEXT_PUBLIC_SUPABASE_URL), {
    headers: { apikey: config.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY },
    signal: AbortSignal.timeout(15000)
  });
  if (!response.ok) throw new Error(`Supabase returned HTTP ${response.status}`);
  const settings = await response.json();
  console.log(JSON.stringify({ reachable: true, emailEnabled: settings.external?.email, emailConfirmationRequired: !settings.mailer_autoconfirm, anonymousSignInEnabled: settings.external?.anonymous_users }, null, 2));
} catch (error) {
  console.error(`Connection check failed: ${error.message}`);
  process.exitCode = 1;
}
