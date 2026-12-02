// Builds schema/item.schema.json from the item files of this repo (2026-12-01). No dependencies, plain Node.
//
//   node scripts/build-schema.mjs <repo folder>
//
// What it promises (so a user's validator never breaks because of a weekly update):
//   - it describes TYPES only (string, number, list, object ...), never lists of allowed values;
//   - it only ever LOOSENS: a property is never removed, a type is only ever added, a required key is only ever
//     dropped from "required", never added. Valid data therefore stays valid under every later version;
//   - every item file in the repo is checked against the new schema before anything is written;
//   - the run stops, writing nothing, if the data looks wrong (not JSON, wrong type/slug for its path, too few files,
//     schemaVersion changed, or more than MAX_CHANGES differences from the schema already in the repo).
import fs from "node:fs"
import path from "node:path"
import { pathToFileURL } from "node:url"

export class SchemaRefused extends Error {}
export const MIN_ITEMS = 100
export const MAX_CHANGES = 12 // more new properties / loosened types than this in one run is not "a week of updates"

const TYPE_ORDER = ["null", "boolean", "integer", "number", "string", "array", "object"]
const typeOf = (v) => (v === null ? "null" : Array.isArray(v) ? "array" : Number.isInteger(v) ? "integer" : typeof v === "number" ? "number" : typeof v)
const normTypes = (list) => {
  const s = new Set(list)
  if (s.has("number")) s.delete("integer") // an integer is a number
  return TYPE_ORDER.filter((t) => s.has(t))
}

// ---- observe: values -> a small description tree ----
function newNode() { return { types: new Set(), props: new Map(), items: null } }
function observe(node, v) {
  const t = typeOf(v)
  node.types.add(t)
  if (t === "array") { node.items ||= newNode(); for (const x of v) observe(node.items, x) }
  if (t === "object") for (const [k, x] of Object.entries(v)) { if (!node.props.has(k)) node.props.set(k, newNode()); observe(node.props.get(k), x) }
}
function toSchema(node) {
  const types = normTypes(node.types)
  const s = { type: types.length === 1 ? types[0] : types }
  if (node.items && node.types.has("array")) s.items = toSchema(node.items)
  if (node.props.size && node.types.has("object")) s.properties = Object.fromEntries([...node.props.keys()].sort().map((k) => [k, toSchema(node.props.get(k))]))
  return s
}

// ---- merge: previous schema + observed schema, loosening only ----
function merge(prev, next, changes, where) {
  if (!prev) { changes.push(`new property ${where}`); return next }
  const pt = [].concat(prev.type), nt = [].concat(next.type)
  const types = normTypes([...pt, ...nt])
  const before = normTypes(pt)
  if (types.join() !== before.join()) changes.push(`${where}: type ${before.join("|")} -> ${types.join("|")}`)
  const out = { type: types.length === 1 ? types[0] : types }
  if (prev.items || next.items) out.items = merge(prev.items, next.items || prev.items, changes, `${where}[]`)
  if (prev.properties || next.properties) {
    const keys = [...new Set([...Object.keys(prev.properties || {}), ...Object.keys(next.properties || {})])].sort()
    out.properties = {}
    for (const k of keys) {
      const p = prev.properties?.[k], n = next.properties?.[k]
      out.properties[k] = merge(p, n || p, changes, `${where}.${k}`)
    }
  }
  return out
}

/** Pure. files: [{path, text}], previous: parsed schema or null. Returns {schema, text, changes, count}. */
export function buildSchema(files, previous) {
  const refuse = (m) => { throw new SchemaRefused(m) }
  const root = newNode()
  const keyCount = new Map()
  const seen = new Set()
  let n = 0
  for (const f of files) {
    const m = /^(tools|agents)\/([a-z0-9][a-z0-9-]*)\.json$/.exec(f.path)
    if (!m) refuse(`unexpected file: ${f.path}`)
    if (seen.has(f.path)) refuse(`duplicate file: ${f.path}`)
    seen.add(f.path)
    let o
    try { o = JSON.parse(f.text) } catch { refuse(`not JSON: ${f.path}`) }
    const type = m[1] === "tools" ? "tool" : "agent"
    if (!o || typeof o !== "object" || Array.isArray(o) || o.type !== type || o.slug !== m[2] || typeof o.name !== "string" || !o.name.trim()) refuse(`file does not match its path: ${f.path}`)
    if (o.schemaVersion !== 1) refuse(`schemaVersion is not 1 in ${f.path}: a human must decide how to version the schema`)
    observe(root, o)
    for (const k of Object.keys(o)) keyCount.set(k, (keyCount.get(k) || 0) + 1)
    n++
  }
  if (n < MIN_ITEMS) refuse(`only ${n} item files found (need at least ${MIN_ITEMS}): wrong folder?`)
  const observed = toSchema(root)
  const changes = []
  const body = previous ? merge(previous, observed, changes, "$") : observed
  const everyItem = [...keyCount.entries()].filter(([, c]) => c === n).map(([k]) => k)
  // required: keys present in EVERY item now, and (when a schema exists) already required before: it can only shrink
  const required = (previous?.required ? everyItem.filter((k) => previous.required.includes(k)) : everyItem).sort()
  if (previous?.required) for (const k of previous.required) if (!required.includes(k)) changes.push(`$.${k}: no longer required`)
  const schema = {
    $schema: "https://json-schema.org/draft/2020-12/schema",
    title: "Intelloro item (tool or agent)",
    description: "Describes the types of the fields in tools/*.json and agents/*.json. Built from the item files; it only ever loosens, so data that is valid today stays valid.",
    ...body,
    required,
  }
  schema.properties.schemaVersion = { type: "integer", const: 1 }
  schema.properties.type = { type: "string", enum: ["tool", "agent"] }
  if (changes.length > MAX_CHANGES) refuse(`${changes.length} schema changes in one run (limit ${MAX_CHANGES}): ${changes.slice(0, 5).join("; ")} ...`)
  return { schema, text: JSON.stringify(schema, null, 2) + "\n", changes, count: n }
}

function readRepo(repo) {
  const out = []
  for (const dir of ["tools", "agents"]) {
    const d = path.join(repo, dir)
    if (!fs.existsSync(d)) throw new SchemaRefused(`missing folder: ${dir}`)
    for (const name of fs.readdirSync(d).sort()) out.push({ path: `${dir}/${name}`, text: fs.readFileSync(path.join(d, name), "utf8") })
  }
  return out
}

/** Minimal check of one item against a schema this file produced (types, required, nested properties, items). */
export function conforms(schema, v, p = "$") {
  const t = typeOf(v)
  const allowed = [].concat(schema.type)
  if (!allowed.includes(t) && !(t === "integer" && allowed.includes("number"))) return `${p}: ${t} not in ${allowed.join("|")}`
  if ("const" in schema && v !== schema.const) return `${p}: not ${schema.const}`
  if (schema.enum && !schema.enum.includes(v)) return `${p}: not one of ${schema.enum.join("|")}`
  if (t === "object") {
    for (const k of schema.required || []) if (!(k in v)) return `${p}.${k}: required`
    for (const [k, x] of Object.entries(v)) {
      if (schema.properties?.[k]) { const e = conforms(schema.properties[k], x, `${p}.${k}`); if (e) return e }
      else if (schema.properties) return `${p}.${k}: not in schema`
    }
  }
  if (t === "array" && schema.items) for (let i = 0; i < v.length; i++) { const e = conforms(schema.items, v[i], `${p}[${i}]`); if (e) return e }
  return null
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  try {
    const repo = process.argv[2]
    if (!repo) throw new SchemaRefused("usage: node scripts/build-schema.mjs <repo folder>")
    const file = path.join(repo, "schema", "item.schema.json")
    const previous = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")) : null
    const files = readRepo(repo)
    const r = buildSchema(files, previous)
    for (const f of files) { const e = conforms(r.schema, JSON.parse(f.text)); if (e) throw new SchemaRefused(`self-check failed on ${f.path}: ${e}`) }
    const unchanged = previous && JSON.stringify(previous, null, 2) + "\n" === r.text
    if (!unchanged) { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, r.text) }
    console.log(`OK: schema for ${r.count} items, ${unchanged ? "unchanged" : `written (${r.changes.length} change(s))`}`)
    for (const c of r.changes) console.log(`  change: ${c}`)
  } catch (e) {
    if (!(e instanceof SchemaRefused)) throw e
    console.error(`REFUSED, nothing written: ${e.message}`)
    process.exit(1)
  }
}
