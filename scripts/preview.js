'use strict';
// Read-only public preview; PHP routing and production redirects are not emulated.
const http = require('http');
const fs = require('fs');
const path = require('path');
const root = path.resolve(__dirname, '..');
const allowedRoots = new Set(['css', 'js', 'assets', 'Elections', 'Perspectives', 'Podcast']);
const allowedPages = new Set(['index.html', 'Article.html', 'Articles.html', 'ElectionArticle.html', 'Elections.html', 'PerspectiveArticle.html', 'Perspectives.html', 'Podcast.html', 'about-us.html', 'Logo-1-removebg-preview.png']);
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif', '.svg': 'image/svg+xml', '.ico': 'image/x-icon' };
http.createServer((req, res) => {
  if (!['GET', 'HEAD'].includes(req.method)) { res.writeHead(405).end(); return; }
  let parts;
  try { parts = decodeURIComponent(new URL(req.url, 'http://localhost').pathname).split('/').filter(Boolean); } catch { res.writeHead(400).end(); return; }
  if (!parts.length) parts = ['index.html'];
  if (parts.length === 1 && parts[0] === 'Admin.html') { res.writeHead(302, { Location: 'https://cms.theangle.co.za/wp-admin/' }).end(); return; }
  if (parts.some(p => p === '.' || p === '..' || p.includes('\\') || p.startsWith('.')) || !(parts.length === 1 ? allowedPages.has(parts[0]) : allowedRoots.has(parts[0]))) { res.writeHead(404).end(); return; }
  const file = path.resolve(root, ...parts);
  const type = types[path.extname(file).toLowerCase()];
  if (!file.startsWith(root + path.sep) || !type) { res.writeHead(404).end(); return; }
  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(404).end(); return; }
    res.writeHead(200, { 'Content-Type': type, 'X-Content-Type-Options': 'nosniff' });
    res.end(req.method === 'HEAD' ? undefined : data);
  });
}).listen(8000, '127.0.0.1', () => console.log('Read-only preview: http://127.0.0.1:8000/'));
