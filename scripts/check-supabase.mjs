// Read-only connectivity check. Does not create users or access customer tables.
import { readFile } from 'node:fs/promises';
let source='';try{source=await readFile(new URL('../.env.local', import.meta.url),'utf8')}catch(error){if(error.code!=='ENOENT')throw error}
const local=Object.fromEntries(source.split(/\r?\n/).filter(line=>line.trim()&&!line.trim().startsWith('#')&&line.includes('=')).map(line=>{const split=line.indexOf('=');return[line.slice(0,split).trim(),line.slice(split+1).trim()]}));
const defaults=JSON.parse(await readFile(new URL('../public-config.json',import.meta.url),'utf8'));const url=process.env.NEXT_PUBLIC_SUPABASE_URL||local.NEXT_PUBLIC_SUPABASE_URL||defaults.url;const key=process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY||local.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY||defaults.key;
try {
  const response = await fetch(new URL('/auth/v1/settings', url), {
    headers: { apikey: key },
    signal: AbortSignal.timeout(15000)
  });
  if (!response.ok) throw new Error(`Supabase returned HTTP ${response.status}`);
  const settings = await response.json();
  console.log(JSON.stringify({ reachable: true, emailEnabled: settings.external?.email, emailConfirmationRequired: !settings.mailer_autoconfirm, anonymousSignInEnabled: settings.external?.anonymous_users }, null, 2));
} catch (error) {
  console.error(`Connection check failed: ${error.message}`);
  process.exitCode = 1;
}
