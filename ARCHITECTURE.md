# Architecture

## System Overview

The project is a static website served by a lightweight Node.js HTTP server.

```text
Browser
  |
  | requests HTML, CSS, JS, images, JSON
  v
Node local server: server.js
  |
  | reads/writes selected JSON files
  v
data/*.json
```

There is no framework build step, database, or backend application server. The site can be edited and previewed locally, then deployed as static files.

## Main Runtime Parts

### Static Pages

The root HTML files are the main public pages:

- `index.html`: home page
- `Articles.html`: article listing page
- `Article.html`: dynamic article detail shell
- `Admin.html`: local admin dashboard
- `Elections.html`, `Perspectives.html`, `Podcast.html`, `about-us.html`: section pages

The section folders contain older or fixed article pages:

- `Elections/`
- `Perspectives/`
- `Podcast/`

### Styling

Responsive styling is mainly in:

- `css/responsive.css`

Many pages also contain inline page-specific styles. When changing shared behavior, prefer the shared CSS file first; only use page-level styles when the change is unique to that page.

### Client JavaScript

- `js/mobile.js`: opens and closes the mobile navigation.
- `js/admin.js`: powers the admin dashboard, login session, post form, author form, tag form, homepage form, imports, exports, and local persistence.
- `js/admin-content.js`: reads published content and injects admin-managed articles into public pages.

### Local Server

`server.js` uses Node core modules only:

- `http`
- `fs`
- `path`
- `zlib`
- `crypto`

It serves files from the project root and currently supports this writable API:

```text
GET /api/posts
PUT /api/posts
GET /api/posts?view=summary
GET /api/posts?view=public
GET /api/posts/:id
PUT /api/posts/:id
DELETE /api/posts/:id
GET /api/posts/:id/image
GET /api/authors
PUT /api/authors
GET /api/tags
PUT /api/tags
GET /api/homepage
PUT /api/homepage
```

The API persists posts to:

```text
data/admin-posts.json
```

`DATA_DIR` can override the data folder when the API runs separately from the website, for example `DATA_DIR=/var/www/theangle/data`. JSON API responses over 512 bytes are gzip-compressed when the client advertises gzip support. Summary and public list responses omit article bodies and embedded PDF data; embedded featured images are served on demand from `/api/posts/:id/image`.

Authors and tags use JSON arrays stored in `admin-authors.json` and `admin-tags.json`. Homepage settings use a JSON object stored in `homepage-settings.json`. All `PUT` routes require a valid `X-Admin-Token` header. Writes validate the existing file and payload, then write to a temporary file and rename it atomically.

The server also protects against path traversal by resolving requested paths and ensuring they remain inside the project root.

### Data Files

The `data/` folder is the lightweight content store:

- `admin-posts.json`: articles, podcast entries, uploaded image data, PDF data, status, SEO fields, and author snapshot fields.
- `admin-authors.json`: reusable author records.
- `admin-tags.json`: reusable tag records.
- `homepage-settings.json`: home page headline and section text settings.
- `image-format-notes.json`: notes about preferred image formats and asset handling.

## Content Flow

### Public Reading Flow

1. A visitor opens a public page such as `index.html` or `Articles.html`.
2. The page loads `js/admin-content.js`.
3. The script tries to read content from the local API first.
4. If the API is not available, it falls back to the JSON files in `data/`.
5. Published posts are rendered into cards, podcast embeds, tag sections, or the `Article.html` detail page.

### Admin Editing Flow

1. An editor opens `Admin.html`.
2. `js/admin.js` signs in through the server-side auth endpoint.
3. After login, it loads posts, authors, tags, and homepage settings.
4. Edits are saved to browser `localStorage` first.
5. The admin loads post summaries, loads one full record when editing, and saves or deletes by post ID. Bulk imports retain the collection `PUT /api/posts` route.
6. If the API is unavailable, the admin dashboard keeps the content in the browser and allows export.

## Current Backend Limitation

The browser code is prepared to call these APIs:

```text
/api/posts
/api/authors
/api/tags
/api/homepage
```

The posts API supports both the legacy collection routes and the summary/detail/per-post routes. Authors, tags, and homepage settings are read from static JSON files or browser storage, but they are not persisted through the server API yet.

Recommended future improvement:

- Add matching `GET` and `PUT` handlers for `/api/authors`, `/api/tags`, and `/api/homepage`.
- Keep the same JSON-file persistence pattern already used by `/api/posts`.

## Deployment Model

The project is suitable for static hosting because the public site can read `data/*.json` directly.

Recommended deployable files:

- Root HTML files
- `css/`
- `js/`
- `assets/`
- `data/`
- `Elections/`
- `Perspectives/`
- `Podcast/`

Local-only files that usually should not be deployed:

- `server.out.log`
- `server.err.log`
- `node_modules/`
- `.git/`

`server.js` is needed for local editing. It is not required by a static host unless the host supports Node.js and you intentionally run it there.

## Security Notes

- Editor sign-in uses a server-side session; the older browser-only PIN was not a security boundary.
- Post mutations require `X-Admin-Token` to match the server's `ADMIN_API_TOKEN` environment value. Browser Basic Auth remains the reverse proxy's responsibility.
- Direct local development can explicitly enable a loopback-only token config with `ALLOW_LOCAL_API_TOKEN=1`; production must leave this disabled.
- Public post reads remain unauthenticated so site visitors can load published content. The current API also retains the legacy full collection GET for compatibility.
- Uploaded images and PDFs can be stored as data URLs in JSON, which can make `admin-posts.json` large.
- Validate large content before committing or deploying.

## Suggested Future Architecture

Short-term improvements:

- Add API support for authors, tags, and homepage settings.
- Add a small backup/export process before editing `data/admin-posts.json`.
- Move repeated inline styles into shared CSS.

Long-term improvements:

- Add persistent shared-session storage or an identity provider if the admin needs multiple application instances.
- Move content storage to a database or hosted CMS if multiple editors need to work at the same time.
- Add automated checks for broken links and malformed JSON.
- Add a deployment pipeline from GitHub to the hosting provider.
