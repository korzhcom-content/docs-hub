#!/usr/bin/env node
// Redirect map: the old EasyQuery.JS API reference (Markdown pages in the docs repo's
// src/content/docs/api-reference-7x/) -> the typedoc pages that replaced it (/easyquery-js/api/).
//
// Kept to document how the map was made; it was run once, against easyquery.js-docs before the old folder
// was deleted (docs.korzh.com plan, step 4.3). It needs that folder and a local typedoc build:
//
//   cd ../easyquery.js-docs && npm run apiref:build         (fills public/api/)
//   node tools/maps/js-api-map.mjs [--docs ../easyquery.js-docs]
//
// It rewrites the "js-api-map" block of _redirects and fails, writing nothing, if a target page is missing.
// The old page's title names the symbol ("Widget class"); its folders name the package and namespace. The
// typedoc page is found by name, case-insensitively, among the build's files. Sources and targets are lower
// case, as Netlify serves both sites (Pretty URLs on the typedoc pages: lower case, no .html).

import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { replaceBlock, formatRules } from './net-api-map.mjs'

const BASE = '/easyquery-js'
const OLD = `${BASE}/api-reference-7x`
const API = `${BASE}/api`
const DIRS = { class: 'classes', interface: 'interfaces', enum: 'enums' }
const KIND_DIRS = ['classes', 'interfaces', 'enums', 'types', 'functions', 'variables']

// Old pages whose symbol is gone or renamed in 7.5.1 / 1.7.0, keyed by the old page path under
// api-reference-7x/ (no trailing /index): the successor's typedoc page (path under api/, without .html).
// Filled from the first run's list of misses; each entry was looked up by hand.
const SUCCESSORS = {
    // Totals* were renamed Aggregates* (and moved to @easydata/core where the base types now live).
    'easydata-packages/core-package/interfaces/calculateoptions-interface': 'interfaces/_easydata_core.AggrCalculationOptions',
    'easydata-packages/core-package/interfaces/totalscalculator-interface': 'interfaces/_easydata_core.AggregatesCalculator',
    'easydata-packages/core-package/interfaces/totalscontainer-interface': 'interfaces/_easydata_core.AggregatesContainer',
    'easydata-packages/core-package/interfaces/totalsvalue-interface': 'modules/_easydata_core',
    'easyquery-packages/core-package/classes/defaulttotalscalculator-class': 'classes/_easyquery_core.DefaultAggregatesCalculator',
    'easyquery-packages/core-package/classes/eqtotalscontainer-class': 'classes/_easyquery_core.EqAggregatesContainer',
    'easyquery-packages/core-package/interfaces/totalsvalue-interface': 'modules/_easyquery_core',
    'easyquery-packages/enterprise-package/classes/eqtotalscalculator-class': 'classes/_easyquery_enterprise.EqServerAggregatesCalculator',
    'easyquery-packages/ui-package/classes/totalsdialog-class': 'modules/_easyquery_ui',
    // Renamed or moved.
    'easydata-packages/ui-package/interfaces/porgressdialog-interface': 'interfaces/_easydata_ui.ProgressDialog',
    'easydata-packages/core-package/classes/httpactionresult-class': 'classes/_easydata_core.HttpClient',
    'easyquery-packages/core-package/interfaces/displayformatdescriptor-interface': 'interfaces/_easydata_core.DisplayFormatDescriptor',
    'easyquery-packages/core-package/interfaces/eqvaluelistresolver-interface': 'interfaces/_easyquery_core.EqValueListLoader',
    'easyquery-packages/odata-package/classes/odatavaluelistresolver-class': 'classes/_easyquery_odata.ODataValueListLoader',
    'easyquery-packages/core-package/interfaces/fetchoptions-interface': 'interfaces/_easyquery_core.FetchDataOptions',
    'easyquery-packages/core-package/interfaces/valueeditordata-interface': 'interfaces/_easydata_core.ValueEditorDTO',
    'easyquery-packages/core-package/interfaces/queryparam-interface': 'modules/_easyquery_core',
    'easyquery-packages/ui-package/classes/displayformatparser-class': 'classes/_easyquery_core.FormatParser',
    'easyquery-packages/ui-package/browserutils-namespace': 'modules/_easydata_ui.browserUtils',
    'easyquery-packages/ui-package/browserutils-namespace/functions': 'modules/_easydata_ui.browserUtils',
    // Gone: the nearest base class, else the package's module page.
    'easyquery-packages/ui-package/classes/bindtoparentcolumnexpressionrenderer-class': 'classes/_easyquery_ui.CustomListExpressionRenderer',
    'easyquery-packages/ui-package/classes/simplecolumnrenderercb-class': 'classes/_easyquery_ui.ColumnRendererCB',
    'easyquery-packages/ui-package/classes/simplecolumnrenderercp-class': 'classes/_easyquery_ui.ColumnRendererCP',
    'easyquery-packages/ui-package/classes/columnrenderersb-class': 'modules/_easyquery_ui',
    'easyquery-packages/ui-package/classes/localewidget-class': 'modules/_easyquery_ui',
    'easyquery-packages/ui-package/classes/querynamewidget-class': 'modules/_easyquery_ui',
    // The jQuery views were removed in 7.x.
    'easyquery-packages/ui-package/classes/advancedsearchviewjquery-class': 'modules/_easyquery_ui',
    'easyquery-packages/ui-package/classes/datafilterviewjquery-class': 'modules/_easyquery_ui',
    'easyquery-packages/ui-package/classes/reportviewjquery-class': 'modules/_easyquery_ui',
}

const frontmatterValue = (md, key) => {
    const fm = md.match(/^---\r?\n([\s\S]*?)\r?\n---/)
    if (!fm) return null
    const m = fm[1].match(new RegExp(`^${key}:\\s*(?:>-\\s*\\r?\\n\\s*)?(.+)$`, 'm'))
    return m ? m[1].trim().replace(/^["']|["']$/g, '') : null
}

// Every typedoc page, by lower-case path without .html -> the real path.
function indexBuild(apiDir) {
    const pages = new Map()
    for (const dir of ['modules', ...KIND_DIRS]) {
        const d = path.join(apiDir, dir)
        if (!fs.existsSync(d)) continue
        for (const f of fs.readdirSync(d).filter(f => f.endsWith('.html')))
            pages.set(`${dir}/${f.replace(/\.html$/, '')}`.toLowerCase(), `${dir}/${f}`)
    }
    return pages
}

const target = key => `${API}/${key}`

export function buildMap({ refDir, apiDir }) {
    const pages = indexBuild(apiDir)
    const rules = []
    const missing = []
    const rel = file => path.relative(refDir, file).split(path.sep).join('/')
    const has = key => pages.has(key)

    const walk = dir => fs.readdirSync(dir, { withFileTypes: true }).flatMap(e =>
        e.isDirectory() ? walk(path.join(dir, e.name)) : e.name.endsWith('.md') && e.name !== '__section.md' ? [path.join(dir, e.name)] : [])

    for (const file of walk(refDir).sort()) {
        const r = rel(file).replace(/\.md$/, '')
        const parts = r.split('/')
        if (parts.at(-1) === 'index') parts.pop()
        const source = (parts.length ? `${OLD}/${parts.join('/')}` : OLD).toLowerCase()
        const md = fs.readFileSync(file, 'utf8')
        const title = frontmatterValue(md, 'title') ?? ''

        // <family>-packages/<pkg>-package[/<ns>-namespace][/<kind folder>][/<page>]
        const fam = parts[0]?.match(/^(\w+)-packages$/)?.[1]
        const pkg = parts[1]?.match(/^(\w+)-package$/)?.[1]
        if (!fam || !pkg) { rules.push([source, `${API}/`]); continue }
        const scope = `_${fam}_${pkg}`
        let rest = parts.slice(2)
        let module = `modules/${scope}`
        const nsFolder = rest[0]?.match(/^(\w+)-namespace$/)?.[1]
        if (nsFolder) { module = `${module}.${nsFolder}`.toLowerCase(); rest = rest.slice(1) }
        const hand = SUCCESSORS[parts.join('/').toLowerCase()]
        if (hand) {
            if (!has(hand.toLowerCase())) missing.push(`${r}: successor ${hand} not in the build`)
            else rules.push([source, target(hand.toLowerCase())])
            continue
        }
        if (!has(module)) { missing.push(`${r}: module page ${module}`); continue }

        // Package / namespace / kind-folder index, functions and variables lists -> the module page.
        if (rest.length === 0 || (rest.length === 1 && /^(classes|interfaces|enumerations|extensions|functions|variables)$/i.test(rest[0]))) {
            rules.push([source, target(module)])
            continue
        }

        const t = title.match(/^(\S+) (class|interface|enum|extensions)$/)
        if (!t) { missing.push(`${r}: unexpected title "${title}"`); continue }
        const [, name, kind] = t
        const ns = module.slice(`modules/${scope}`.length)    // "" or ".<ns>"
        const candidates = kind === 'extensions'
            // An augmentation's members are on the augmented type's own page, in whichever package declares it.
            ? [...pages.keys()].filter(k => /^(classes|interfaces)\//.test(k) && k.endsWith(`.${name.toLowerCase()}`) && !k.slice(k.indexOf('/') + 1).replace(/^_\w+?_\w+?\./, '').includes('.'))
            : [`${DIRS[kind]}/${scope}${ns}.${name}`.toLowerCase(), ...KIND_DIRS.map(d => `${d}/${scope}${ns}.${name}`.toLowerCase())].filter(has)
        const found = [...new Set(candidates)]
        if (found.length === 1 || (found.length > 1 && kind !== 'extensions')) rules.push([source, target(found[0])])
        else missing.push(`${r}: ${name} ${kind}${found.length ? ` (several: ${found.join(', ')})` : ''}`)
    }
    return { rules, missing }
}

function main(argv) {
    const hubDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
    const i = argv.indexOf('--docs')
    const docsDir = path.resolve(hubDir, i >= 0 ? argv[i + 1] : '../easyquery.js-docs')
    const refDir = path.join(docsDir, 'src/content/docs/api-reference-7x')
    const apiDir = path.join(docsDir, 'public/api')
    for (const d of [refDir, apiDir]) if (!fs.existsSync(d)) throw new Error(`Not found: ${d}`)

    const { rules, missing } = buildMap({ refDir, apiDir })
    if (missing.length) {
        console.error(`${missing.length} page(s) with no target in the typedoc build:\n  ${missing.join('\n  ')}`)
        process.exit(1)
    }
    const file = path.join(hubDir, '_redirects')
    const header = `# EasyQuery.JS: old API reference -> typedoc pages. Generated by tools/maps/js-api-map.mjs; do not edit.`
    fs.writeFileSync(file, replaceBlock(fs.readFileSync(file, 'utf8'), 'js-api-map', [header, ...formatRules(rules)]))
    console.log(`${rules.length} rules written to _redirects (js-api-map)`)
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main(process.argv.slice(2))
