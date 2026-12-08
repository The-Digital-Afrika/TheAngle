# The Angle

The public site reads published content from WordPress at `https://cms.theangle.co.za`. Editors publish through the WordPress administration dashboard. WordPress is the only publishing system.

## Local read-only preview

Requires Node.js 18 or newer and network access to the public WordPress REST API. From this repository run:

```powershell
node scripts/preview.js
```

Open http://127.0.0.1:8000/ and press Ctrl+C to stop. This preview serves selected public files only, binds to loopback and does not serve the legacy admin, data files or PHP source. It reads live **published** CMS content but does not edit it. CMS CORS configuration must allow the local origin. It redirects `/Admin.html` to the CMS administration path; the active production redirect destination still requires verification. It does not execute PHP or reproduce Nginx API responses, server-rendered SEO, or production caching. `npm start` starts the same preview.

## Architecture and deployment

See [ARCHITECTURE.md](ARCHITECTURE.md) and [docs/CONTENT_WORKFLOW.md](docs/CONTENT_WORKFLOW.md). The repository source `server/article-seo-production.php` is deployed at `/opt/theangle-wordpress/article-seo-production.php`; its HTML templates are expected under `/var/www/theangle`. PHP must execute outside the public document root, never be served as source. This repository does not contain the verified active Nginx or WordPress configuration. Deployment, routing and permissions must be checked separately; no deployment is performed by this project.

## Continuous integration

The GitHub Actions workflow `.github/workflows/ci.yml` runs on pushes to `Mbali` or `main`, pull requests targeting `main`, and manual dispatch. It uses Node.js 22 and PHP 8.3 with cURL; validates tracked JavaScript and the PHP SEO script; runs `node --test --test-reporter=tap tests/wordpress-routing.test.js tests/seo-indexing.test.js`; rejects skipped, todo or cancelled tests; and checks required production files and the absence of the retired publishing backend and data stores. It requires at least the existing 18 tests so missing suites cannot pass unnoticed. Action references are pinned to full commit hashes and the workflow grants only read access to repository contents.

For local checks, install Node.js 22 and PHP 8.3 with cURL, then run:

```powershell
node --test --test-reporter=tap tests/wordpress-routing.test.js tests/seo-indexing.test.js
php -l server/article-seo-production.php
git ls-files '*.js' | ForEach-Object { node --check $_; if ($LASTEXITCODE -ne 0) { throw "Invalid JavaScript: $_" } }
```

Check the test summary reports zero skipped, todo and cancelled tests. The workflow is CI only: it does not access the VPS, use deployment credentials, or deploy. A future Phase 2 deployment process can require successful CI and separately define its reviewed deployment and production verification steps.
