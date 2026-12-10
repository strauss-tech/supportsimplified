// Copies the worker credential directly from Vault to Edge secrets; never prints it.
import { execFileSync } from 'node:child_process';
import { writeFile,unlink } from 'node:fs/promises';
const run=command=>execFileSync('pwsh.exe',['-NoProfile','-Command',command],{encoding:'utf8',stdio:['ignore','pipe','pipe']});
let stage='read worker credential';
try{
 const data=JSON.parse(run('npx --yes supabase db query --remote --yes "select decrypted_secret from vault.decrypted_secrets where name=\'northbridge_notification_worker\'"'));
 const secret=data.rows[0].decrypted_secret;
 stage='set Edge secret';
 await writeFile('.env.notification-worker','SUPPORT_WORKER_SECRET='+secret+'\n',{mode:0o600});
 run('npx --yes supabase secrets set --env-file .env.notification-worker --yes');
 stage='read gateway key';
 const keys=JSON.parse(run('npx --yes supabase projects api-keys --remote --output json'));
 const candidates=Array.isArray(keys)?keys:keys.api_keys||keys.keys||[];
 const anon=candidates.find(k=>k.name==='anon');
 const value=anon?.api_key||anon?.key;
 if(!value||!/^eyJ[A-Za-z0-9_.-]+$/.test(value))throw Error('Legacy gateway key unavailable.');
 stage='save gateway key';
 await writeFile('.test-worker-key.sql',"do $$ begin if not exists(select 1 from vault.secrets where name='northbridge_gateway_key') then perform vault.create_secret('"+value+"','northbridge_gateway_key'); end if; end $$;",{mode:0o600});
 run('npx --yes supabase db query --remote --file .test-worker-key.sql --yes');
 console.log('Worker credential configured; platform JWT verification remains enabled.');
}catch(error){console.error('Worker configuration stopped at: '+stage+' ('+(error.code||'request failed')+'). No credentials printed.');process.exitCode=1}
finally{await unlink('.env.notification-worker').catch(()=>{});await unlink('.test-worker-key.sql').catch(()=>{})}
