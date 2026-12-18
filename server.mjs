import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { resolve, extname, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = fileURLToPath(new URL('.', import.meta.url)).replace(/[\\/]$/, '');
let envText = '';
try { envText = await readFile(resolve(root, '.env.local'), 'utf8'); } catch (error) { if (error.code !== 'ENOENT') throw error; }
const local = Object.fromEntries(envText.split(/\r?\n/).filter(x => x.includes('=') && !x.trim().startsWith('#')).map(x => { const i=x.indexOf('='); return [x.slice(0,i).trim(),x.slice(i+1).trim()]; }));
const defaults = JSON.parse(await readFile(resolve(root, 'public-config.json'), 'utf8'));
const config = {
  url: process.env.NEXT_PUBLIC_SUPABASE_URL || local.NEXT_PUBLIC_SUPABASE_URL || defaults.url,
  key: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || local.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || defaults.key
};
const types = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.woff2': 'font/woff2', '.svg': 'image/svg+xml' };
const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://localhost');
    let pathname = decodeURIComponent(url.pathname);
    if (pathname === '/config.json') { res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(config)); return; }
    if (pathname === '/tracklify-status') {
      const tracking = (url.searchParams.get('number') || '').trim().toUpperCase();
      if (!/^TKL[0-9A-F]{32}$/.test(tracking)) { res.writeHead(400, {'Content-Type':'application/json'}); res.end(JSON.stringify({error:'Invalid tracking number'})); return; }
      const upstream = await fetch('https://tracklify.live/api/tracking?number=' + encodeURIComponent(tracking), {headers:{Accept:'application/json'}});
      const body = await upstream.text();
      res.writeHead(upstream.status, {'Content-Type':'application/json', 'Cache-Control':'no-store'}); res.end(body); return;
    }
    const redirects = { '/index.html': '/', '/support.html': '/support', '/inbox.html': '/admin', '/support/': '/support', '/admin/': '/admin' };
    if (redirects[pathname]) { res.writeHead(308, { Location: redirects[pathname] + url.search }); res.end(); return; }
    const routes = { '/support': '/support.html', '/admin': '/inbox.html' };
    pathname = routes[pathname] || pathname;
    const publicFiles = ['/', '/index.html', '/support.html', '/inbox.html', '/styles.css', '/chat.css', '/app.js', '/chat.js', '/support-widget.js', '/assets/supabase.js', '/backend.js', '/admin-settings.js'];
    if (!publicFiles.includes(pathname) && !/^\/assets\/[a-zA-Z0-9._-]+\.(jpg|webp|svg|woff2)$/.test(pathname)) { res.writeHead(404); res.end('Not found'); return; }
    const file = resolve(root, '.' + (pathname === '/' ? '/index.html' : pathname));
    if (!file.startsWith(root + sep)) { res.writeHead(403); res.end(); return; }
    const data = await readFile(file);
    res.writeHead(200, { 'Content-Type': types[extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
    res.end(data);
  } catch { res.writeHead(404); res.end('Not found'); }
});
const port = Number(process.env.PORT || 3000);
const host = process.env.HOST || '0.0.0.0';
server.listen(port, host, () => console.log(`Listening on http://${host}:${server.address().port}`));
