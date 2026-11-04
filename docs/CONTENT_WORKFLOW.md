# Content Workflow

## Admin Dashboard

Open the admin dashboard locally:

```text
http://127.0.0.1:8000/Admin.html
```

Set the existing `ADMIN_API_TOKEN` in the Node service environment. Nginx must pass the authenticated API request to Node with an `X-Admin-Token` header; the Node server checks that header against the environment value.

For local PowerShell use:

```powershell
$env:ADMIN_API_TOKEN = 'choose-a-local-test-token'
$env:ALLOW_LOCAL_API_TOKEN = '1'
npm start
```

Use the dashboard to manage:

- Posts and article drafts
- Authors
- Tags
- Homepage headline settings
- Podcast/video entries
- PDF and image-backed posts

## Saving Content

The dashboard always saves to browser storage first. When the Node server is running, posts are also persisted to:

```text
data/admin-posts.json
```

The admin fetches a compact summary for the list, retrieves a full post only when editing, and updates/deletes one post by ID. The server keeps the older collection endpoints for imports and older admin pages. For deployments where the API runs outside the website root, set `DATA_DIR` to the live data directory (on the current VPS, `/var/www/theangle/data`). JSON API responses support gzip compression, and public pages request embedded images separately so those large image payloads are not repeated in the posts-list response.

### API Authentication and VPS Configuration

All post write routes require a valid `X-Admin-Token` request header that matches `ADMIN_API_TOKEN`. This API token check is separate from the existing browser Basic Auth. On the VPS, also set `NODE_ENV=production` and `DATA_DIR=/var/www/theangle/data`. Keep the token in a root-readable environment file or the service manager's secret store, not in the repository.

For direct local use, set `ADMIN_API_TOKEN` and `ALLOW_LOCAL_API_TOKEN=1`, then start the server on its default `127.0.0.1` host. The admin page obtains the token through a loopback-only development endpoint and sends it on writes. Never enable `ALLOW_LOCAL_API_TOKEN` in production. On the VPS, Nginx supplies `X-Admin-Token` to Node, while browser Basic Auth remains separate and unchanged.

If the dashboard shows a browser-only or file-mode warning, start the local server and open the admin page through `http://127.0.0.1:8000/Admin.html` instead of opening `Admin.html` directly from File Explorer.

## Publishing Posts

Published posts must include the required fields enforced by `js/admin.js`, including:

- Title
- Slug
- Author
- Category
- Publish date
- Excerpt
- Body content
- Featured image
- Featured image alt text
- Meta title
- Meta description

Draft posts can be saved with fewer fields.

## Public Rendering

Public pages only render posts with:

```text
status: "published"
```

Published content is injected by `js/admin-content.js` into elements such as:

```html
<div data-admin-content="featured"></div>
<div data-admin-content="articles"></div>
<div data-admin-content="podcasts"></div>
```

Article detail pages use:

```text
Article.html?slug=example-slug
```

or:

```text
Article.html?id=post-id
```

## Export and Backup

Before major edits:

1. Open `Admin.html`.
2. Export posts from the dashboard.
3. Keep the exported JSON as a backup.
4. Commit the updated `data/*.json` files to Git.

Recommended Git flow after content changes:

```powershell
git status
git add data js css *.html assets
git commit -m "Update site content"
git push
```

## Image and PDF Notes

The admin dashboard accepts SVG, PNG, JPG, WEBP, GIF, and PDF uploads. Browser-stored uploads are encoded into JSON as data URLs, so large files can make `data/admin-posts.json` very large.

Recommended practice:

- Use compressed images.
- Prefer SVG for icons and simple graphics.
- Use raster formats for real photography.
- Keep PDFs small.
- For large media, host the file separately and paste the URL when possible.

## Known Persistence Gap

Posts persist through the local API.

Authors, tags, and homepage settings currently fall back to static JSON files and browser storage because `server.js` does not yet implement writable endpoints for:

```text
/api/authors
/api/tags
/api/homepage
```

Until those endpoints are added, verify changes in these files before deploy:

```text
data/admin-authors.json
data/admin-tags.json
data/homepage-settings.json
```
