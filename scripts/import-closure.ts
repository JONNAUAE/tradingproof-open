// Computes the import closure of the app (runtime + type-only imports) from its entry
// points, resolving the `@/` and `@tp/*` aliases and the module aliases in
// next.config.js. Usage:
//   bun scripts/import-closure.ts            → summary (files, lines, bytes)
//   bun scripts/import-closure.ts --list     → every file in the closure
//   bun scripts/import-closure.ts --orphans  → files under src/ and packages/ NOT in the closure
//   bun scripts/import-closure.ts --why <path-fragment> → one import chain that reaches it
//   bun scripts/import-closure.ts --runtime  → runtime imports only (Bun.Transpiler.scanImports)
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { join, dirname, resolve, relative } from 'node:path'

const ROOT = resolve(import.meta.dir, '..')
const args = process.argv.slice(2)
const RUNTIME_ONLY = args.includes('--runtime')

const ENTRIES = [
  'src/app/layout.tsx',
  'src/app/page.tsx',
  'src/app/api/[...fixture]/route.ts',
  'src/i18n/request.ts',
  'src/open/OpenDashboard.tsx',
  'src/open/registry.ts',
  'src/open/chartBridge.ts',
]

// Module aliases (keep in sync with next.config.js and tsconfig.json paths).
const ALIASES: Record<string, string> = {
  '@tp/types': 'packages/types/src/index.ts',
  '@tp/indicators': 'packages/indicators/src/index.ts',
  '@clerk/nextjs': 'src/open/stubs/clerk.tsx',
  'socket.io-client': 'src/open/socketShim.ts',
}

const EXTS = ['.ts', '.tsx', '.js', '.jsx', '.mjs', '.json']

function resolveFile(base: string): string | null {
  if (existsSync(base) && statSync(base).isFile()) return base
  for (const e of EXTS) if (existsSync(base + e)) return base + e
  for (const e of EXTS) {
    const idx = join(base, 'index' + e)
    if (existsSync(idx)) return idx
  }
  return null
}

function resolveSpec(spec: string, from: string): string | null | 'external' {
  if (ALIASES[spec]) return existsSync(join(ROOT, ALIASES[spec])) ? join(ROOT, ALIASES[spec]) : null
  if (spec.startsWith('@/')) return resolveFile(join(ROOT, 'src', spec.slice(2)))
  if (spec.startsWith('@tp/')) {
    const [, pkg, ...rest] = spec.split('/')
    return resolveFile(join(ROOT, 'packages', pkg, 'src', ...rest))
  }
  if (spec.startsWith('.')) return resolveFile(resolve(dirname(from), spec))
  return 'external'
}

const transpiler = new Bun.Transpiler({ loader: 'tsx' })
// Static/dynamic imports, re-exports, require() and `new URL('./x.worker.ts', import.meta.url)` (workers).
const SPEC_RE = /^[ \t]*(?:import|export)\s+(?:type\s+)?(?:[^;'"]*?\s+from\s+)?['"]([^'"]+)['"]|import\(\s*['"]([^'"]+)['"]\s*\)|require\(\s*['"]([^'"]+)['"]\s*\)|new URL\(\s*['"]([^'"]+)['"]\s*,\s*import\.meta\.url/gm
const WORKER_RE = /new URL\(\s*['"]([^'"]+)['"]\s*,\s*import\.meta\.url/g

function specsOf(file: string): string[] {
  const src = readFileSync(file, 'utf8')
  if (file.endsWith('.json')) return []
  if (RUNTIME_ONLY) {
    const workers = [...src.matchAll(WORKER_RE)].map(m => m[1])
    try {
      return [...transpiler.scanImports(src).map(i => i.path), ...workers]
    } catch {
      return workers
    }
  }
  const out: string[] = []
  for (const m of src.matchAll(SPEC_RE)) out.push(m[1] ?? m[2] ?? m[3] ?? m[4])
  return out
}

const seen = new Map<string, string | null>() // file → parent
const importers = new Map<string, Set<string>>() // file → files that import it
const missing: Array<{ from: string; spec: string }> = []
const externals = new Map<string, number>()
const queue: string[] = []
for (const e of ENTRIES) {
  const f = join(ROOT, e)
  if (existsSync(f)) {
    seen.set(f, null)
    queue.push(f)
  }
}
while (queue.length) {
  const file = queue.shift()!
  for (const spec of specsOf(file)) {
    const r = resolveSpec(spec, file)
    if (r === 'external') {
      const name = spec.startsWith('@') ? spec.split('/').slice(0, 2).join('/') : spec.split('/')[0]
      externals.set(name, (externals.get(name) ?? 0) + 1)
      continue
    }
    if (!r) {
      missing.push({ from: relative(ROOT, file), spec })
      continue
    }
    if (!importers.has(r)) importers.set(r, new Set())
    importers.get(r)!.add(file)
    if (!seen.has(r)) {
      seen.set(r, file)
      queue.push(r)
    }
  }
}

const files = [...seen.keys()].map(f => relative(ROOT, f)).sort()

function walk(dir: string, acc: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name)
    if (statSync(p).isDirectory()) walk(p, acc)
    else if (/\.(tsx?|jsx?|json)$/.test(name) && !/\.test\.tsx?$/.test(name)) acc.push(relative(ROOT, p))
  }
  return acc
}

if (args.includes('--list')) {
  console.log(files.join('\n'))
} else if (args.includes('--orphans')) {
  const inClosure = new Set(files)
  const all = [...walk(join(ROOT, 'src')), ...walk(join(ROOT, 'packages'))]
  console.log(all.filter(f => !inClosure.has(f)).join('\n'))
} else if (args.includes('--uses')) {
  // Names every closure file imports from the given files (comma-separated paths).
  const targets = new Set(args[args.indexOf('--uses') + 1].split(',').map(p => join(ROOT, p)))
  const STMT_RE = /^[ \t]*(?:import|export)\s+(type\s+)?([^;'"]*?)\s+from\s+['"]([^'"]+)['"]|import\(\s*['"]([^'"]+)['"]\s*\)/gm
  const names = new Map<string, Set<string>>()
  for (const f of seen.keys()) {
    if (targets.has(f) || f.endsWith('.json')) continue
    const src = readFileSync(f, 'utf8')
    for (const m of src.matchAll(STMT_RE)) {
      const spec = m[3] ?? m[4]
      const r = resolveSpec(spec, f)
      if (typeof r !== 'string' || !targets.has(r)) continue
      const key = relative(ROOT, r)
      if (!names.has(key)) names.set(key, new Set())
      const clause = m[4] ? '(dynamic import)' : (m[2] ?? '').replace(/\s+/g, ' ')
      names.get(key)!.add(`${clause}   ← ${relative(ROOT, f)}`)
    }
  }
  for (const [k, v] of names) console.log(`== ${k}\n  ${[...v].join('\n  ')}`)
} else if (args.includes('--importers')) {
  // Direct importers of every closure file whose path matches the regex.
  const re = new RegExp(args[args.indexOf('--importers') + 1])
  for (const f of [...seen.keys()].filter(f => re.test(relative(ROOT, f))).sort()) {
    const from = [...(importers.get(f) ?? [])].map(x => relative(ROOT, x)).filter(x => !re.test(x))
    if (from.length) console.log(`${relative(ROOT, f)}  ←  ${from.join(', ')}`)
  }
} else if (args.includes('--why')) {
  const frag = args[args.indexOf('--why') + 1]
  const hit = [...seen.keys()].find(f => f.includes(frag))
  if (!hit) console.log('not in closure')
  else {
    const chain: string[] = []
    let cur: string | null | undefined = hit
    while (cur) {
      chain.push(relative(ROOT, cur))
      cur = seen.get(cur)
    }
    console.log(chain.reverse().join('\n  → '))
  }
} else {
  let lines = 0
  let bytes = 0
  for (const f of files) {
    const s = readFileSync(join(ROOT, f), 'utf8')
    bytes += s.length
    lines += s.split('\n').length
  }
  console.log(`closure: ${files.length} files, ${lines} lines, ${(bytes / 1024).toFixed(0)} KiB`)
  console.log(`externals: ${[...externals.keys()].sort().join(', ')}`)
  if (missing.length) {
    console.log(`unresolved (${missing.length}):`)
    for (const m of missing) console.log(`  ${m.from} → ${m.spec}`)
  }
}
