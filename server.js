const http = require('http');
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const crypto = require('crypto');

const root = __dirname;
const port = Number(process.env.PORT || 8000);
const host = process.env.HOST || '127.0.0.1';
const dataDir = process.env.DATA_DIR || path.join(root, 'data');
const postsFile = path.join(dataDir, 'admin-posts.json');
const maxBodyBytes = 15 * 1024 * 1024;
const expectedToken = process.env.ADMIN_API_TOKEN;

const types = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.json': 'application/json; charset=utf-8',
  '.pdf': 'application/pdf'
};

function sendJson(request, response, status, value) {
  const payload = Buffer.from(JSON.stringify(value));
  response.statusCode = status;
  response.setHeader('Content-Type', 'application/json; charset=utf-8');
  response.setHeader('Vary', 'Accept-Encoding');
  response.setHeader('Cache-Control', 'no-store');

  if (payload.length > 512 && /\bgzip\b/.test(request.headers['accept-encoding'] || '')) {
    response.setHeader('Content-Encoding', 'gzip');
    zlib.gzip(payload, (error, compressed) => {
      if (error) {
        response.removeHeader('Content-Encoding');
        response.end(payload);
        return;
      }
      response.end(compressed);
    });
    return;
  }

  response.end(payload);
}

function readPosts() {
  return fs.promises.readFile(postsFile, 'utf8')
    .then(data => {
      const posts = JSON.parse(data || '[]');
      if (!Array.isArray(posts)) throw new Error('Posts file must contain an array.');
      return posts;
    })
    .catch(error => {
      if (error.code === 'ENOENT') return [];
      throw error;
    });
}

async function persistPosts(posts) {
    await fs.promises.mkdir(dataDir, { recursive: true });
    const temporaryFile = `${postsFile}.${process.pid}.tmp`;
    await fs.promises.writeFile(temporaryFile, JSON.stringify(posts, null, 2), 'utf8');
    await fs.promises.rename(temporaryFile, postsFile);
}

let writeQueue = Promise.resolve();
function updatePosts(mutator) {
  const operation = writeQueue.catch(() => {}).then(async () => {
    const posts = await readPosts();
    const result = await mutator(posts);
    if (result && result.posts) await persistPosts(result.posts);
    return result && result.value;
  });
  writeQueue = operation.then(() => undefined, () => undefined);
  return operation;
}

function readRequestBody(request) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let bytes = 0;
    request.on('data', chunk => {
      bytes += chunk.length;
      if (bytes > maxBodyBytes) {
        reject(Object.assign(new Error('Request body is too large.'), { statusCode: 413 }));
        request.destroy();
        return;
      }
      chunks.push(chunk);
    });
    request.on('end', () => {
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8') || 'null'));
      } catch (error) {
        reject(Object.assign(new Error('Invalid JSON payload.'), { statusCode: 400 }));
      }
    });
    request.on('error', reject);
  });
}

function hasValidAdminToken(request) {
  const receivedToken = String(request.headers['x-admin-token'] || '');
  const receivedDigest = crypto.createHash('sha256').update(receivedToken).digest();
  const expectedDigest = crypto.createHash('sha256').update(String(expectedToken || '')).digest();
  return Boolean(expectedToken) && crypto.timingSafeEqual(receivedDigest, expectedDigest);
}

function summaryPost(post, includeImage) {
  if (!post || typeof post !== 'object') return post;
  const { content, pdfData, image, authorPicture, url, ...summary } = post;
  const imageIsData = /^data:image\//i.test(String(image || ''));
  const urlIsData = /^data:/i.test(String(url || ''));
  if (includeImage && image && !imageIsData) summary.image = image;
  if (includeImage && imageIsData) summary.hasImage = true;
  if (pdfData || urlIsData) summary.hasPdf = true;
  if (url && !urlIsData) summary.url = url;
  return summary;
}

async function handlePostsApi(request, response, url) {
  const postId = url.pathname === '/api/posts' ? null : decodeURIComponent(url.pathname.slice('/api/posts/'.length));

  if (request.method !== 'GET') {
    if (!expectedToken) {
      sendJson(request, response, 503, { error: 'Admin API token is not configured.' });
      return;
    }
    if (!hasValidAdminToken(request)) {
      sendJson(request, response, 401, { error: 'Invalid or missing X-Admin-Token header.' });
      return;
    }
  }

  if (request.method === 'GET') {
    const posts = await readPosts();
    if (postId) {
      const post = posts.find(item => String(item.id) === postId || item.slug === postId);
      sendJson(request, response, post ? 200 : 404, post || { error: 'Post not found.' });
      return;
    }
    const view = url.searchParams.get('view');
    sendJson(request, response, 200, view === 'summary' || view === 'public'
      ? posts.map(post => summaryPost(post, view === 'public'))
      : posts);
    return;
  }

  if (request.method === 'PUT') {
    const payload = await readRequestBody(request);
    if (postId) {
      if (!payload || typeof payload !== 'object' || Array.isArray(payload) || String(payload.id) !== postId) {
        sendJson(request, response, 400, { error: 'Post payload ID must match the URL.' });
        return;
      }
      await updatePosts(posts => {
        const index = posts.findIndex(item => String(item.id) === postId);
        if (index < 0) posts.unshift(payload);
        else posts[index] = Object.assign({}, posts[index], payload);
        return { posts };
      });
      sendJson(request, response, 200, { ok: true, id: postId });
      return;
    }
    if (!Array.isArray(payload)) {
      sendJson(request, response, 400, { error: 'Posts must be an array.' });
      return;
    }
    await updatePosts(() => ({ posts: payload }));
    sendJson(request, response, 200, { ok: true });
    return;
  }

  if (request.method === 'DELETE' && postId) {
    const removed = await updatePosts(posts => {
      const remaining = posts.filter(item => String(item.id) !== postId);
      if (remaining.length === posts.length) return { value: false };
      return { posts: remaining, value: true };
    });
    if (!removed) {
      sendJson(request, response, 404, { error: 'Post not found.' });
      return;
    }
    sendJson(request, response, 200, { ok: true, id: postId });
    return;
  }

  sendJson(request, response, 405, { error: 'Method not allowed.' });
}

const server = http.createServer(async (request, response) => {
  response.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  let url;
  try {
    url = new URL(request.url, 'http://localhost');
  } catch (error) {
    sendJson(request, response, 400, { error: 'Invalid request URL.' });
    return;
  }

  if (url.pathname === '/api/posts' || url.pathname.startsWith('/api/posts/')) {
    const imageMatch = url.pathname.match(/^\/api\/posts\/([^/]+)\/image$/);
    if (imageMatch && request.method === 'GET') {
      try {
        const posts = await readPosts();
        const post = posts.find(item => String(item.id) === decodeURIComponent(imageMatch[1]));
        const image = post && post.image;
        if (!image) {
          response.writeHead(404);
          response.end();
          return;
        }
        if (!/^data:image\//i.test(image)) {
          if (!/^https?:\/\//i.test(image)) {
            response.writeHead(415);
            response.end();
            return;
          }
          response.writeHead(302, { Location: image, 'Cache-Control': 'public, max-age=3600' });
          response.end();
          return;
        }
        const match = image.match(/^data:(image\/[a-z0-9.+-]+);base64,([\s\S]+)$/i);
        if (!match) {
          response.writeHead(415);
          response.end();
          return;
        }
        response.writeHead(200, { 'Content-Type': match[1], 'Cache-Control': 'public, max-age=3600' });
        response.end(Buffer.from(match[2], 'base64'));
      } catch (error) {
        sendJson(request, response, 500, { error: 'Could not read post image.' });
      }
      return;
    }
    try {
      await handlePostsApi(request, response, url);
    } catch (error) {
      if (error.statusCode) {
        sendJson(request, response, error.statusCode, { error: error.message });
      } else {
        console.error('Posts API error:', error);
        sendJson(request, response, 500, { error: 'Could not process posts request.' });
      }
    }
    return;
  }

  const cleanPath = decodeURIComponent(url.pathname).replace(/^\/+/, '');
  const filePath = path.resolve(root, cleanPath || 'index.html');
  if (filePath !== root && !filePath.startsWith(`${root}${path.sep}`)) {
    response.writeHead(403);
    response.end('Forbidden');
    return;
  }

  fs.readFile(filePath, (error, data) => {
    if (error) {
      response.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      response.end('Not found');
      return;
    }
    response.writeHead(200, {
      'Content-Type': types[path.extname(filePath).toLowerCase()] || 'application/octet-stream',
      'Referrer-Policy': 'strict-origin-when-cross-origin'
    });
    response.end(data);
  });
});

server.listen(port, host, () => {
  console.log(`The Angle Africa is running at http://${host === '0.0.0.0' ? 'localhost' : host}:${port}/Admin.html`);
  console.log(`Posts are stored in ${postsFile}`);
});
