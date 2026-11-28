import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';
const root = path.resolve('dist');
const port = Number(process.env.SUNOSAATHI_PORT || 4173);
const host = process.env.SUNOSAATHI_HOST || '127.0.0.1';
const mime = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml' };
try { await stat(path.join(root, 'index.html')); }
catch { console.error('Build SunoSaathi first. Expected dist/index.html.'); process.exit(1); }
const server = createServer(async (request, response) => {
  if (!['GET', 'HEAD'].includes(request.method)) { response.writeHead(405); response.end(); return; }
  try {
    const pathname = decodeURIComponent(new URL(request.url, 'http://localhost').pathname);
    const relative = pathname === '/' || pathname === '/staff' || pathname.startsWith('/join/') ? 'index.html' : pathname.slice(1);
    const filename = path.resolve(root, relative);
    if (!filename.startsWith(root + path.sep)) { response.writeHead(403); response.end(); return; }
    const body = await readFile(filename);
    response.writeHead(200, { 'Content-Type': mime[path.extname(filename)] || 'application/octet-stream', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
    response.end(request.method === 'HEAD' ? undefined : body);
  } catch { response.writeHead(404); response.end('File unavailable.'); }
});
server.on('error', error => { console.error(`Could not start SunoSaathi on ${host}:${port}. ${error.message}`); process.exitCode = 1; });
server.listen(port, host, () => console.log(`SunoSaathi is running at http://${host}:${port}/staff`));
