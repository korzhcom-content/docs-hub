// node --test tools/test
import { test } from "node:test";
import assert from "node:assert/strict";
import handler, { canonicalApiPath } from "../../netlify/edge-functions/api-canonical.js";

test("old docfx and typedoc forms go to the canonical page", () => {
    const cases = {
        "/easyquery-net/api/Korzh.EasyQuery.Services.FileModelLoaderSettings.html": "/easyquery-net/api/korzh.easyquery.services.filemodelloadersettings",
        "/easyquery-net/api/Korzh.EasyQuery.Services.html/": "/easyquery-net/api/korzh.easyquery.services",
        "/easyquery-net/api/korzh.easyquery.services.filemodelloadersettings.html": "/easyquery-net/api/korzh.easyquery.services.filemodelloadersettings",
        "/easyquery-net/api/Korzh.EasyQuery.Services.FileModelLoaderSettings": "/easyquery-net/api/korzh.easyquery.services.filemodelloadersettings",
        "/easyquery-net/api/korzh.easyquery.services/": "/easyquery-net/api/korzh.easyquery.services",
        "/easyquery-net/api/AspNetCore.Pages_EasyQuery_AdHocReporting.html/": "/easyquery-net/api/aspnetcore.pages_easyquery_adhocreporting",
        "/easyquery-net/api/index.html": "/easyquery-net/api/",
        "/easyquery-js/api/classes/_easydata_core.EasyDataTable.html": "/easyquery-js/api/classes/_easydata_core.easydatatable",
        "/easyquery-js/api/modules/_easyquery_core.html": "/easyquery-js/api/modules/_easyquery_core",
        "/easyquery-js/api/index.html": "/easyquery-js/api/",
    };
    for (const [from, to] of Object.entries(cases)) assert.equal(canonicalApiPath(from), to, from);
});

test("canonical pages, files and other paths are left alone", () => {
    for (const p of [
        "/easyquery-net/api/",
        "/easyquery-net/api/korzh.easyquery.services.filemodelloadersettings",
        "/easyquery-net/api/easydata.aggregation.aggregationsettings",
        "/easyquery-net/api/public/docfx.min.css",
        "/easyquery-net/api/public/docfx.min.js",
        "/easyquery-net/api/images/favicon.ico",
        "/easyquery-net/api/images/korzh-docs-black.png",
        "/easyquery-net/api/toc.html",
        "/easyquery-net/api/namespaces/toc.html",
        "/easyquery-net/api/sitemap.xml",
        "/easyquery-net/api/xrefmap.yml",
        "/easyquery-js/api/",
        "/easyquery-js/api/classes/_easydata_core.easydatatable",
        "/easyquery-js/api/assets/main.js",
        "/easyquery-js/api/assets/style.css",
        "/easyquery-js/api/assets/Search.js",
        "/easyquery-js/api/sitemap.xml",
        "/easyquery-net/Introduction",
        "/ersk/api/Foo.html",
    ])
        assert.equal(canonicalApiPath(p), null, p);
});

test("the handler redirects with 301 and keeps the query string", async () => {
    const res = await handler(new Request("https://docs.korzh.com/easyquery-net/api/Korzh.EasyQuery.Query.html?q=1"));
    assert.equal(res.status, 301);
    assert.equal(res.headers.get("location"), "/easyquery-net/api/korzh.easyquery.query?q=1");
    assert.equal(await handler(new Request("https://docs.korzh.com/easyquery-net/api/korzh.easyquery.query")), undefined);
});
