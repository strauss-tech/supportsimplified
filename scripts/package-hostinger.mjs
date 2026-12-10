import { mkdir,readFile,writeFile,copyFile } from 'node:fs/promises';
await import('./build.mjs');
const out='dist';await mkdir(out+'/assets',{recursive:true});
for(const name of ['index.html','support.html','inbox.html','styles.css','chat.css','app.js','chat.js','backend.js','admin-settings.js','support-widget.js'])await copyFile(name,out+'/'+name);
for(const name of ['favicon.svg','nunito-regular.woff2','nunito-bold.woff2','nunito-extrabold.woff2','OFL.txt','hero-retail.webp','hero-tablet.webp','supabase.js'])await copyFile('assets/'+name,out+'/assets/'+name);
let env={};try{env=Object.fromEntries((await readFile('.env.local','utf8')).split(/\r?\n/).filter(x=>x.includes('=')&&!x.trim().startsWith('#')).map(x=>{const i=x.indexOf('=');return[x.slice(0,i).trim(),x.slice(i+1).trim()] }))}catch(error){if(error.code!=='ENOENT')throw error}
const defaults=JSON.parse(await readFile('public-config.json','utf8'));const url=process.env.NEXT_PUBLIC_SUPABASE_URL||env.NEXT_PUBLIC_SUPABASE_URL||defaults.url;const key=process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY||env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY||defaults.key;
await writeFile(out+'/config.json',JSON.stringify({url,key}));
await writeFile(out+'/.htaccess',`Options -Indexes -MultiViews
DirectoryIndex index.html
RewriteEngine On
RewriteRule ^support/?$ support.html [END]
RewriteRule ^admin/?$ inbox.html [END]
<FilesMatch "^\\.">
Require all denied
</FilesMatch>
`);
for(const name of ['index.html','support.html','inbox.html']){let html=await readFile(out+'/'+name,'utf8');html=html.replace(/(src|href)="(assets\/|styles\.css|chat\.css|app\.js|chat\.js|support-widget\.js)/g,'$1="/$2');await writeFile(out+'/'+name,html)}
console.log('Hostinger package built: dist/ (public assets only).');
