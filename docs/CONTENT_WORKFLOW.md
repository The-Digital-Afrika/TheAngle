# Content workflow

Editors create and publish content in the WordPress CMS at `https://cms.theangle.co.za` using its administration interface. WordPress, PublishPress Authors and Yoast are the sources for post status, author profiles, categories, tags, featured media and SEO. The public frontend requests published posts only; WordPress must deny unauthenticated access to drafts and private posts.

The homepage, Articles and combined Perspectives listing consume the WordPress REST API. The podcast page loads published full podcast episodes and extracts supported YouTube links; Shorts are not displayed. The archive ordering fields and category IDs are documented in [ARCHITECTURE.md](../ARCHITECTURE.md). Individual pages use `Article.html?slug=...`, `ElectionArticle.html?slug=...`, or `PerspectiveArticle.html?slug=...` as selected by category. The PHP SEO script handles those routes and the recovered set of legacy ID redirects when configured by Nginx.

The old custom publishing dashboard, JSON stores and APIs have been removed. Do not commit content exports or private data as a publishing workflow. See [README.md](../README.md) for the safe read-only preview and its limitations. Manual homepage controls from the retired admin are not automatically equivalent to the recovered WordPress homepage; review editorial requirements separately before adding functionality.

## Choosing the homepage feature

1. Sign in to the WordPress administration dashboard with an account permitted to edit and publish posts and mark them sticky.
2. Open or create the post for an article, perspective, election story or full podcast episode. Set its category, title, author, excerpt and featured image as appropriate. For a podcast, include a supported HTTPS YouTube link or embed in the post body.
3. In the post editor's post settings or summary, enable **Stick to the top of the blog** (the wording and location can vary by WordPress editor version). Publish or update the post. A featured image alone does not select the homepage feature.
4. Open the homepage and confirm the feature after any site or browser caches refresh. To select another post reliably, remove the sticky setting from the previous feature and make the desired published post sticky.

The frontend chooses the first eligible published sticky post: known original publication dates newest first, followed by posts with unknown original dates in archive order; equal sort positions use the higher WordPress post ID. If no eligible post is sticky, the newest eligible published post is used. The next two eligible posts fill the supporting positions, and displayed post IDs are excluded from subsequent homepage sections. Shorts, unpublished posts and podcasts without a valid supported YouTube video are not eligible. A podcast without a featured image uses its YouTube thumbnail.

The recovered integration reads standard WordPress **posts** and the public REST API's sticky flag. The exact editor control and permissions, REST exposure of sticky status, categories, pagination headers and published posts, and cache behaviour must be verified in the CMS. If this installation does not allow podcast posts to be made sticky, a WordPress-side featured field or comparable mechanism exposed in the REST API would need separate design and configuration; no CMS changes are made here.
