# docs-hub

The site behind **docs.korzh.com**: the index page of Korzh.com's product documentation and the routing
that serves each product's docs from its own Netlify site.

| Path | Product | Docs repository |
|---|---|---|
| `/easyquery-net/` | EasyQuery.NET (docs + API reference) | `korzhcom-content/easyquery.net-docs-astro` |
| `/easyquery-js/` | EasyQuery.JS (docs + API reference) | `korzhcom-content/easyquery.js-docs` |
| `/ersk/` | EasyReport Starter Kit | `korzhcom-content/ersk-docs` |

A static site with no build step: `index.html`, `404.html` and `_redirects` (proxies to the docs sites
and the redirects for old documentation URLs). Being set up; work happens on `dev`, `main` publishes.

`_redirects` also proxies the website's analytics collector (`/assets/js/analytics.js`) and the
collector endpoint (`/t/*` → `account.korzh.com`), as korzh.com does, so the docs pages count their
page views same-origin; the docs sites' `tools/analytics.js` loads them on this host.
