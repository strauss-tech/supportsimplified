import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { resolve, extname, sep } from 'node:path';
const root = process.cwd();
const types = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.woff2': 'font/woff2', '.svg': 'image/svg+xml' };
const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://localhost');
    let pathname = decodeURIComponent(url.pathname);
    const redirects = { '/index.html': '/', '/support.html': '/support', '/inbox.html': '/admin', '/support/': '/support', '/admin/': '/admin' };
    if (redirects[pathname]) { res.writeHead(308, { Location: redirects[pathname] + url.search }); res.end(); return; }
    const routes = { '/support': '/support.html', '/admin': '/inbox.html' };
    pathname = routes[pathname] || pathname;
    const publicFiles = ['/', '/index.html', '/support.html', '/inbox.html', '/styles.css', '/chat.css', '/app.js', '/chat.js', '/support-widget.js'];
    if (!publicFiles.includes(pathname) && !/^\/assets\/[a-zA-Z0-9._-]+\.(jpg|webp|svg|woff2)$/.test(pathname)) { res.writeHead(404); res.end('Not found'); return; }
    const file = resolve(root, '.' + (pathname === '/' ? '/index.html' : pathname));
    if (!file.startsWith(root + sep)) { res.writeHead(403); res.end(); return; }
    const data = await readFile(file);
    res.writeHead(200, { 'Content-Type': types[extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
    res.end(data);
  } catch { res.writeHead(404); res.end('Not found'); }
});
server.listen(3000, '127.0.0.1', () => console.log('Local: http://localhost:3000'));
