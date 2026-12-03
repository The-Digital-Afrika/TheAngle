# Architecture

## Production content flow

The public HTML, CSS and JavaScript load published WordPress REST API content from `https://cms.theangle.co.za/wp-json/wp/v2`. `js/wordpress-adapter.js` normalizes posts, embedded terms, featured media, PublishPress authors and Yoast data. `js/admin-content.js` renders the homepage, article and category pages; `js/wordpress-podcasts.js` renders podcasts and Shorts. `js/vendor/purify.min.js` is DOMPurify 3.5.0 (licence notice retained in the file); article HTML is sanitized and YouTube embeds are separately constructed from validated IDs. `js/mobile.js` and the existing styles supply navigation and responsive layouts.

WordPress is the publishing system. The former custom dashboard, Node publishing backend and publishing JSON stores have been removed from the working tree. Public pages must not depend on `/api/` or `/public-api/`. The reported production Nginx behaviour is HTTP 410 for these prefixes and a redirect from `/Admin.html` to WordPress administration; the active configuration has not been independently inspected.

## Article SEO and URLs

`server/article-seo-production.php` is the recovered production script; its documented production destination is `/opt/theangle-wordpress/article-seo-production.php`, outside the public document root. It expects templates in `/var/www/theangle` and PHP 8.3 with cURL and outbound HTTPS to WordPress. Nginx must pass requests for `Article.html`, `ElectionArticle.html` and `PerspectiveArticle.html` and their query strings to PHP, while preventing direct source disclosure. The exact active Nginx configuration, FastCGI mapping, permissions and destination must be verified before deployment; do not assume an example configuration represents production.

The script fetches published posts, supplies title, description, social metadata, canonical URL and NewsArticle JSON-LD, and maps ten legacy `Article.html?id=` values to slugs. It routes category-specific article pages and returns noindex on unavailable or unpublished content. It hard-codes `index, follow` on successful responses even when Yoast specifies different robots directives; the client uses Yoast robots values. This conflict needs editorial and SEO review before changing behaviour. The legacy map is not proof that all historical URLs are covered.

## WordPress dependencies

- Public REST access to published posts and tags, `_embed` relationships, featured media and pagination headers; cross-origin response headers must allow browser access to the API and expose `X-WP-TotalPages` and `X-WP-Total`.
- PublishPress Authors data in the post `authors` field, with embedded WordPress author fallback, and Yoast SEO `yoast_head_json`.
- Category IDs used by the recovered code: 5 for article listings, 9 podcasts, 10 Shorts, 11 Elections, 12 Perspectives; 13 is excluded from general listings. Verify their names and all exclusion rules in the target CMS.
- Custom REST fields `angle_archive_order` and `angle_original_date_unknown` for video ordering and unknown dates. Their registration and the production plugin versions are not included here and must be inspected separately.
- Google Fonts, Font Awesome, YouTube and YouTube thumbnail services are external dependencies. Production copies of shared CSS, JavaScript and image assets have not been compared to the repository.

The client requests `status=publish` and filters responses again; PHP independently checks post status. WordPress permissions must enforce draft privacy server-side. Do not publish private data, secrets or server-side PHP source as static assets. Use the read-only preview described in README for frontend work; it does not simulate PHP or production Nginx.
