# Content workflow

Editors create and publish content in the WordPress CMS at `https://cms.theangle.co.za` using its administration interface. WordPress, PublishPress Authors and Yoast are the sources for post status, author profiles, categories, tags, featured media and SEO. The public frontend requests published posts only; WordPress must deny unauthenticated access to drafts and private posts.

The homepage, Articles, Elections and Perspectives pages consume the WordPress REST API. The podcast page loads published podcast and Shorts posts and extracts supported YouTube links. The archive ordering fields and category IDs are documented in [ARCHITECTURE.md](../ARCHITECTURE.md). Individual pages use `Article.html?slug=...`, `ElectionArticle.html?slug=...`, or `PerspectiveArticle.html?slug=...` as selected by category. The PHP SEO script handles those routes and the recovered set of legacy ID redirects when configured by Nginx.

The old custom publishing dashboard, JSON stores and APIs have been removed. Do not commit content exports or private data as a publishing workflow. See [README.md](../README.md) for the safe read-only preview and its limitations. Manual homepage controls from the retired admin are not automatically equivalent to the recovered WordPress homepage; review editorial requirements separately before adding functionality.
