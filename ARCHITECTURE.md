# Architecture

## Production content flow

The public HTML, CSS and JavaScript load published WordPress REST API content from `https://cms.theangle.co.za/wp-json/wp/v2`. `js/wordpress-adapter.js` normalizes posts, embedded terms, featured media, PublishPress authors and Yoast data. `js/admin-content.js` renders the homepage, article and category pages; `js/wordpress-podcasts.js` renders podcasts and Shorts. `js/vendor/purify.min.js` is DOMPurify 3.5.0 (licence notice retained in the file); article HTML is sanitized and YouTube embeds are separately constructed from validated IDs. `js/mobile.js` and the existing styles supply navigation and responsive layouts.

WordPress is the publishing system. The former custom dashboard, Node publishing backend and publishing JSON stores have been removed from the working tree. Public pages must not depend on `/api/` or `/public-api/`. The reported production Nginx behaviour is HTTP 410 for these prefixes and a redirect from `/Admin.html` to WordPress administration; the active configuration has not been independently inspected.

## Article SEO and URLs

`server/article-seo-production.php` is the recovered production script; its documented production destination is `/opt/theangle-wordpress/article-seo-production.php`, outside the public document root. It expects templates in `/var/www/theangle` and PHP 8.3 with cURL and outbound HTTPS to WordPress. Nginx must pass requests for `Article.html`, `ElectionArticle.html` and `PerspectiveArticle.html` and their query strings to PHP, while preventing direct source disclosure. The exact active Nginx configuration, FastCGI mapping, permissions and destination must be verified before deployment; do not assume an example configuration represents production.

The script fetches published posts, supplies title, description, social metadata, canonical URL and NewsArticle JSON-LD, and maps ten legacy `Article.html?id=` values to slugs. It routes category-specific article pages and returns noindex on unavailable or unpublished content. For published posts on `theangle.co.za` and `www.theangle.co.za`, PHP and the client use Yoast index and follow settings, defaulting to `index, follow` when those settings are absent. Invalid settings are handled conservatively. Other hosts and unavailable posts use `noindex, nofollow`. Production JavaScript retains the server-generated robots tag; verify that Nginx does not add a conflicting `X-Robots-Tag`. The legacy map is not proof that all historical URLs are covered.

## WordPress dependencies

- Public REST access to published posts and tags, `_embed` relationships and featured media. Cross-origin configuration must allow the website origin to read the API; exposing `X-WP-TotalPages` and `X-WP-Total` is recommended. If pagination headers are unavailable, the client follows full pages until a short page or WordPress?s explicit out-of-range error. Repeated pages and unexpected errors fail visibly instead of returning an incomplete collection.
- PublishPress Authors data in the post `authors` field, with embedded WordPress author fallback, and Yoast SEO `yoast_head_json`.
- Category IDs used by the recovered code: 5 for article listings, 9 podcasts, 10 Shorts, 11 Elections, 12 Perspectives; 13 is excluded from general listings. Verify their names and all exclusion rules in the target CMS.
- Custom REST fields `angle_archive_order` and `angle_original_date_unknown` for video ordering and unknown dates. Their registration and the production plugin versions are not included here and must be inspected separately.
- Google Fonts, Font Awesome, YouTube and YouTube thumbnail services are external dependencies. Production copies of shared CSS, JavaScript and image assets have not been compared to the repository.

The client requests `status=publish` and filters responses again; PHP independently checks post status. WordPress permissions must enforce draft privacy server-side. Do not publish private data, secrets or server-side PHP source as static assets. Use the read-only preview described in README for frontend work; it does not simulate PHP or production Nginx.

## Elections URLs

The former `Elections.html` listing provides a client-side redirect and fallback link to `Perspectives.html`. For production, configure an Nginx permanent redirect for that listing path only, preserving any required query parameters. Do not redirect `ElectionArticle.html`: existing election article routes and their PHP-generated canonical URLs remain unchanged. Verify the existing FastCGI mapping and legacy ID redirects before deployment.

The combined listing and homepage read all published REST pages before sorting and deduplicating by WordPress ID. Posts with a known publication date appear newest first; migrated posts marked with an unknown original date follow them in archive order, because their migration timestamp is not a reliable publication date.

Article URL slugs use the same PHP and frontend contract: 1?200 lowercase ASCII letters, digits or hyphens, without rewriting or truncation. Article routes use category IDs: 9 or 10 are video categories; otherwise 11 takes precedence over 12, then the general article route. The election and perspective Back links both lead to Perspectives.
