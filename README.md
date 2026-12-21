# docs-hub

The site behind **docs.korzh.com**: the index page of Korzh.com's product documentation and the routing
that serves each product's docs from its own Netlify site.

| Path | Product | Docs repository | Netlify site proxied |
|---|---|---|---|
| `/easyquery-net/` | EasyQuery.NET (docs + API reference) | `korzhcom-content/easyquery.net-docs-astro` | `easyquerynet-docs-astro.netlify.app` (production, from `main`) |
| `/easyquery-js/` | EasyQuery.JS (docs + API reference) | `korzhcom-content/easyquery.js-docs` | `easyqueryjs-docs-astro.netlify.app` (production, from `main`) |
| `/ersk/` | EasyReport Starter Kit | `korzhcom-content/ersk-docs` | `ersk-docs-astro.netlify.app` (production, from `main`) |

A static site with no build step (plus one edge function, below), deployed by Netlify (site `korzh-docs`; `main` is production, `dev` has a
branch deploy at `dev--korzh-docs.netlify.app`, pull requests get deploy previews). Work happens on `dev`;
`main` publishes.

| File | What it is |
|---|---|
| `index.html`, `404.html`, `assets/`, `favicon.ico` | The index page (one card per product) and the not-found page |
| `_redirects` | All the routing, below |
| `robots.txt` | The sitemap of each product's docs |
| `netlify.toml` | Publish directory `.`; the `dev` branch deploy also gets `X-Robots-Tag: noindex` |
| `tools/maps/` | The scripts that generated the API redirect maps in `_redirects` |
| `netlify/edge-functions/api-canonical.js` | Sends the other forms of an API page's address to its canonical one (below); tests in `tools/test/` |

## Routing (`_redirects`)

Netlify applies the first rule that matches, top to bottom. The file has five parts, in this order:

1. **Analytics.** `/assets/js/analytics.js` → korzh.com and `/t/*` → `account.korzh.com/api/t/`, as korzh.com
   proxies them, so the docs pages count their page views same-origin. The docs sites' `tools/analytics.js`
   loads the collector on this host. Moving either path stops the counting.
2. **The .NET API map** (`# BEGIN net-api-map`, 663 rules, 301): every page of the old Markdown API reference
   (`/easyquery-net/api-reference/...`) → its docfx page under `/easyquery-net/api/`.
3. **The JS API map** (`# BEGIN js-api-map`, 361 rules, 301): every page of the old `api-reference-7x/` →
   its typedoc page under `/easyquery-js/api/`.
4. **Retired pages** (301): docs pages that no longer exist → the closest page that does (a few hand-written
   rules; add one when a page is removed or renamed without a redirect of its own).
5. **The proxies** (`200!`): `/easyquery-net/*`, `/easyquery-js/*`, `/ersk/*` → the docs site that serves
   that base path. They must come last: they match everything under their base, the old API paths included.

Old korzh.com docs URLs (`korzh.com/easyquery/docs/...` and the others) are redirected by the website's own
`_redirects` to the same path under the new base here; for old API pages the maps above take them the rest
of the way. Each docs site's own `netlify.toml` handles only its `/` (→ its start page).

Targets in the maps are the URLs Netlify actually serves the generated pages at (Pretty URLs: lower case,
no `.html`), so an old link takes one redirect, not two.

### API pages: one address each (edge function)

An API page is canonical at its path in lower case, without `.html` and without a trailing slash
(`/easyquery-net/api/korzh.easyquery.query`). The docs sites redirect the other forms (`Korzh.EasyQuery.Query.html`,
upper case, a trailing slash) themselves, but the `200!` proxies follow that redirect and answer 200, so here every
form served the page, and Google picked the old `.html` addresses as canonical over ours (Search Console,
2026-12). `netlify/edge-functions/api-canonical.js` runs on `/easyquery-net/api/*` and `/easyquery-js/api/*`
before `_redirects` and answers such a request with a 301 to the canonical address. It leaves alone the API
index, canonical pages, and the pages' files (`public/`, `images/`, `assets/`, `toc.html`, the sitemap and
anything else with a file extension). `node --test tools/test` runs its tests.

### Regenerating a map

The maps were made once, from the old API folders before they were deleted from the docs repos, and are
committed output. To make one again, check out the docs repo at a commit that still has the folder, build
its API locally, then run the script from this repo (the docs repos sit next to it in the umbrella):

```sh
cd ../easyquery.net-docs && npm run apiref:build && cd -
node tools/maps/net-api-map.mjs          # or js-api-map.mjs; --docs <path> for another checkout
```

Each script rewrites only its own `BEGIN`/`END` block and fails, writing nothing, if any target is missing
from the build. Old pages with no direct successor are listed by hand in the script (`NOT_IN_DOCFX` in the
.NET one, `SUCCESSORS` in the JS one).

## Adding a product

1. Give the product's docs site a base path that is a single folder (`/<product>/`) and `site:
   'https://docs.korzh.com'` in its `astro.config.mjs`, and build it into `dist/<product>/`.
2. Add a proxy rule at the end of `_redirects`:
   `/<product>/*  https://<its Netlify site>.netlify.app/<product>/:splat  200!`.
3. Add a card to `index.html` (and a link to `404.html`), its sitemap to `robots.txt`, and a row to the
   table above.
4. If it used to live on korzh.com, redirect the old paths on the website (`source/_redirects`) to
   `https://docs.korzh.com/<product>/:splat`.
