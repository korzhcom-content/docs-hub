#!/usr/bin/env node
// Redirect map: the old EasyQuery.NET API reference (Markdown pages made by AistDoc, one per type, in the docs
// repo's src/content/docs/api-reference/) -> the docfx pages that replaced it (/easyquery-net/api/).
//
// Made in the docs.korzh.com plan, step 4.2, and run again when the docfx build changes which types have a page.
// It needs the old folder (deleted in easyquery.net-docs 2f4604c) and a local docfx build, side by side:
//
//   cd ../easyquery.net-docs && npm run apiref:build        (fills public/api/)
//   git archive 2f4604c^ src/content/docs/api-reference | tar -x -C <dir>
//   node tools/add-indexes.js <dir>/src/content/docs        (the namespace index.md files were never committed)
//   cp -r public <dir>/
//   cd ../docs-hub && node tools/maps/net-api-map.mjs --docs <dir>
//
// It rewrites the block between "# BEGIN net-api-map" and "# END net-api-map" in _redirects and fails, writing
// nothing, if any target page is missing from the docfx build.
//
// Sources use the new base (/easyquery-net/api-reference/...): korzh.com sends every old docs URL there
// (/easyquery/docs/* -> https://docs.korzh.com/easyquery-net/:splat), and this map takes it the rest of the way.
// Targets are in the form Netlify serves docfx pages (Pretty URLs: lower case, no .html), so a hit takes one
// redirect here, not two.

import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const BASE = '/easyquery-net'
const OLD = `${BASE}/api-reference`
const API = `${BASE}/api`
const KINDS = ['class', 'interface', 'enum', 'struct']

// The step 1 removals: pages AistDoc no longer produced for 7.5.1 / 1.7.0, redirected on korzh.com to a
// successor page of the old reference. The successor is resolved through this same map.
const REMOVED = {
    'easydata-core/easydata-services-namespace/containernotfoundexception-class': 'easydata-core/easydata-namespace/containernotfoundexception-class',
    'easydata-core/easydata-services-namespace/easydatamanagerexception-class': 'easydata-core/easydata-namespace/easydatamanagerexception-class',
    'easydata-core/easydata-services-namespace/entitynotfoundexception-class': 'easydata-core/easydata-namespace/recordnotfoundexception-class',
    'korzh-easyquery/korzh-easyquery-namespace/sortdirection-enum': 'easydata-core/easydata-namespace/sortdirection-enum',
    'korzh-easyquery-db/korzh-easyquery-db-namespace/dbutils-class': 'korzh-easyquery-db/korzh-easyquery-db-namespace/sqlutils-class',
    'korzh-easyquery-sqlservergate/korzh-easyquery-dbgates-namespace/sqlclientgate-class': 'korzh-easyquery-sqlservergate/korzh-easyquery-dbgates-namespace/sqlservergate-class',
    'korzh-easyquery/korzh-easyquery-services-namespace/totalscontainer-totalscontainerbuilder-class': 'korzh-easyquery-db/korzh-easyquery-services-namespace/aggregatescontainerbuilder-class',
    'korzh-easyquery/korzh-easyquery-services-namespace/totalsoptions-class': 'easydata-core/easydata-aggregation-namespace/aggregationsettings-class',
    'korzh-easyquery/korzh-easyquery-services-namespace/totalsoptions-coloptions-class': 'easydata-core/easydata-aggregation-namespace/aggregationsettings-class',
}

// Types the old reference had but the docfx build does not, and the page their old URL goes to instead.
// build-api.mjs documents Korzh.EasyQuery.EntityFrameworkCore.Relational at net8.0 (apiref.json "frameworks"),
// which has EntityFrameworkCore3PlusExtensions in place of the EF Core 2-only class (same six methods). If a
// later build brings a type back, the script fails on this table ("now in the build") — delete the entry and
// run it again.
const NOT_IN_DOCFX = {
    'Korzh.EasyQuery.EntityFrameworkCore.EntityFrameworkCore2Extensions': 'Korzh.EasyQuery.EntityFrameworkCore.EntityFrameworkCore3PlusExtensions',
}

// Split on any of `seps`, but not inside <...> (generic arguments). Copied from step 1's lib/naming.mjs.
export function splitTopLevel(s, seps) {
    const parts = []
    let depth = 0, cur = ''
    for (const ch of s) {
        if (ch === '<') depth++
        if (ch === '>') depth--
        if (depth === 0 && seps.includes(ch)) {
            parts.push(cur)
            cur = ''
            continue
        }
        cur += ch
    }
    parts.push(cur)
    return parts
}

// "public [static|abstract|sealed ]* class Korzh.EasyQuery.Linq.LinqQueryBuilder/BuilderResult<T>"
// -> docfx uid file name "Korzh.EasyQuery.Linq.LinqQueryBuilder.BuilderResult-1" (step 1's parseTypeFile logic:
// the declaration line holds the real name; generics -> "-<arity>", nested "/" -> ".").
export function uidFromDeclaration(declLine) {
    const d = declLine.trim().match(/^public (?:(?:static|abstract|sealed) )*(class|interface|enum|struct) (\S.*)$/)
    if (!d) return null
    return splitTopLevel(d[2].trim(), ['.', '/']).map(seg => {
        const g = seg.match(/^([^<]+)<(.*)>$/)
        return g ? `${g[1]}-${splitTopLevel(g[2], [',']).length}` : seg
    }).join('.')
}

const frontmatterValue = (md, key) => {
    const fm = md.match(/^---\r?\n([\s\S]*?)\r?\n---/)
    if (!fm) return null
    const m = fm[1].match(new RegExp(`^${key}:\\s*(?:>-\\s*\\r?\\n\\s*)?(.+)$`, 'm'))
    return m ? m[1].trim().replace(/^["']|["']$/g, '') : null
}

const prettyTarget = file => `${API}/${file.replace(/\.html$/, '').toLowerCase()}`

export function buildMap({ refDir, apiDir }) {
    const apiFiles = new Set(fs.readdirSync(apiDir).filter(f => f.endsWith('.html')))
    const rules = []          // [source, target]
    const missing = []
    const bySlug = new Map()  // old page path under api-reference/ -> target

    const add = (rel, file) => {
        if (!apiFiles.has(file)) { missing.push(`${rel} -> ${file}`); return }
        const target = prettyTarget(file)
        bySlug.set(rel, target)
        rules.push([rel ? `${OLD}/${rel}` : OLD, target])
    }

    rules.push([OLD, `${API}/`])
    bySlug.set('', `${API}/`)

    for (const pkg of fs.readdirSync(refDir, { withFileTypes: true }).filter(e => e.isDirectory()).map(e => e.name).sort()) {
        rules.push([`${OLD}/${pkg}`, `${API}/`])
        bySlug.set(pkg, `${API}/`)
        const pkgDir = path.join(refDir, pkg)
        for (const ns of fs.readdirSync(pkgDir, { withFileTypes: true }).filter(e => e.isDirectory()).map(e => e.name).sort()) {
            const nsDir = path.join(pkgDir, ns)
            const index = fs.readFileSync(path.join(nsDir, 'index.md'), 'utf8')
            const title = frontmatterValue(index, 'title')
            const nsName = title && title.match(/^(\S+) namespace$/)?.[1]
            if (!nsName) throw new Error(`No namespace title in ${pkg}/${ns}/index.md`)
            add(`${pkg}/${ns}`, `${nsName}.html`)

            for (const f of fs.readdirSync(nsDir).filter(f => f.endsWith('.md') && f !== 'index.md' && f !== '__section.md').sort()) {
                const md = fs.readFileSync(path.join(nsDir, f), 'utf8')
                const decl = md.split(/\r?\n/).find(l => /^public .*\b(class|interface|enum|struct) /.test(l))
                const uid = decl && uidFromDeclaration(decl)
                if (!uid) throw new Error(`No declaration line in ${pkg}/${ns}/${f}`)
                const slug = frontmatterValue(md, 'slug')
                const rel = slug ? slug.replace(/^api-reference\//, '') : `${pkg}/${ns}/${f.replace(/\.md$/, '')}`
                if (!KINDS.includes(rel.split('-').pop())) throw new Error(`Unexpected page slug: ${rel}`)
                const fallback = NOT_IN_DOCFX[uid]
                if (fallback && apiFiles.has(`${uid}.html`)) throw new Error(`${uid} is now in the build: remove it from NOT_IN_DOCFX`)
                add(rel, `${fallback ?? uid}.html`)
            }
        }
    }

    for (const [removed, successor] of Object.entries(REMOVED)) {
        if (bySlug.has(removed)) throw new Error(`"${removed}" is listed as removed but still exists`)
        const target = bySlug.get(successor)
        if (!target) { missing.push(`${removed} -> successor ${successor} (not in the map)`); continue }
        rules.push([`${OLD}/${removed}`, target])
    }

    return { rules, missing }
}

export function replaceBlock(redirects, name, lines) {
    const begin = `# BEGIN ${name}`, end = `# END ${name}`
    const block = [begin, ...lines, end].join('\n')
    const re = new RegExp(`${begin}[\\s\\S]*?${end}`)
    if (re.test(redirects)) return redirects.replace(re, block)
    throw new Error(`_redirects has no "${begin}" ... "${end}" block`)
}

export const formatRules = rules => rules.map(([s, t]) => `${s}  ${t}  301`)

function main(argv) {
    const hubDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
    const i = argv.indexOf('--docs')
    const docsDir = path.resolve(hubDir, i >= 0 ? argv[i + 1] : '../easyquery.net-docs')
    const refDir = path.join(docsDir, 'src/content/docs/api-reference')
    const apiDir = path.join(docsDir, 'public/api')
    for (const d of [refDir, apiDir]) if (!fs.existsSync(d)) throw new Error(`Not found: ${d}`)

    const { rules, missing } = buildMap({ refDir, apiDir })
    if (missing.length) {
        console.error(`${missing.length} target(s) missing from the docfx build:\n  ${missing.join('\n  ')}`)
        process.exit(1)
    }
    const file = path.join(hubDir, '_redirects')
    const header = `# EasyQuery.NET: old API reference -> docfx pages. Generated by tools/maps/net-api-map.mjs; do not edit.`
    fs.writeFileSync(file, replaceBlock(fs.readFileSync(file, 'utf8'), 'net-api-map', [header, ...formatRules(rules)]))
    console.log(`${rules.length} rules written to _redirects (net-api-map)`)
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main(process.argv.slice(2))
