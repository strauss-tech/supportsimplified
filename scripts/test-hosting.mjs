import {mkdtemp,copyFile,readFile,rm,mkdir} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {spawn} from 'node:child_process';
import assert from 'node:assert/strict';
const dir=await mkdtemp(join(tmpdir(),'northbridge-hosting-'));
try {
  for(const name of ['server.mjs','public-config.json','index.html','support.html','inbox.html'])await copyFile(name,join(dir,name));
  await mkdir(join(dir,'assets'));await copyFile('assets/supabase.js',join(dir,'assets/supabase.js'));
  for(const override of [false,true]){
    const env={...process.env,PORT:'0',HOST:'0.0.0.0'};
    delete env.NEXT_PUBLIC_SUPABASE_URL;delete env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
    if(override){env.NEXT_PUBLIC_SUPABASE_URL='https://override.example';env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY='public-test-key';}
    const child=spawn(process.execPath,[join(dir,'server.mjs')],{env,cwd:tmpdir(),stdio:['ignore','pipe','pipe']});
    try{
      const port=await new Promise((resolve,reject)=>{let log='';const timer=setTimeout(()=>reject(Error('Startup timeout')),10000);child.stdout.on('data',d=>{log+=d;const match=log.match(/0\.0\.0\.0:(\d+)/);if(match){clearTimeout(timer);resolve(match[1])}});child.on('exit',code=>{clearTimeout(timer);reject(Error('Server exited: '+code))});child.stderr.on('data',d=>{clearTimeout(timer);reject(Error(String(d)))})});
      const base='http://127.0.0.1:'+port;
      for(const path of ['/','/support','/admin','/assets/supabase.js'])assert.equal((await fetch(base+path)).status,200,path);
      const config=await fetch(base+'/config.json').then(r=>r.json());
      assert.deepEqual(config,override?{url:env.NEXT_PUBLIC_SUPABASE_URL,key:env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY}:JSON.parse(await readFile('public-config.json','utf8')));
      assert.equal((await fetch(base+'/.env.local')).status,404);
      const redirect=await fetch(base+'/support.html?widget=1',{redirect:'manual'});assert.equal(redirect.status,308);assert.equal(redirect.headers.get('location'),'/support?widget=1');
    }finally{const stopped=new Promise(resolve=>child.once('exit',resolve));child.kill();await stopped;}
  }
  console.log('PASS: startup without .env.local, assigned port, public binding, clean URLs, bundle, redirects and environment overrides.');
}finally{await rm(dir,{recursive:true,force:true})}
