// Applies the weekly export of intelloro.com to this repo (2026-12-01). No dependencies, plain Node.
//
//   node scripts/apply-export.mjs <export.json> <repo folder>
//
// Rules (the owner wants: only items whose data changed are updated, nothing else is touched):
//   - a file is written only when its text differs from the file in the repo, or the file is new;
//   - a file is NEVER deleted: an item that left the site stays as it was and is only listed;
//   - the whole run stops, writing nothing, if anything looks wrong (shape, size, too many changes).
// It never commits or pushes; the workflow does that after this script says OK.
import fs from "node:fs"
import path from "node:path"
import { pathToFileURL } from "node:url"

export const MAX_CHANGED = 100        // a bigger change is not "a week of updates": a person must look at it
// Fields that a weekly job on intelloro.com refreshes for many items at once (2026-12-03: GitHub star counts are
// re-read from GitHub every week, 171 items changed on one day). A file whose ONLY change is one of these does not
// count toward MAX_CHANGED, so routine refreshes never stop the run. Every other check stays as it was.
export const ROUTINE_FIELDS = new Set(["githubStars"])

/** True when the two file texts differ only in ROUTINE_FIELDS. */
export function onlyRoutineChange(oldText, newText) {
  let a, b
  try { a = JSON.parse(oldText); b = JSON.parse(newText) } catch { return false }
  for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) {
    if (ROUTINE_FIELDS.has(k)) continue
    if (JSON.stringify(a[k]) !== JSON.stringify(b[k])) return false
  }
  return true
}
export const MIN_SHARE_OF_REPO = 0.9  // an export with far fewer items than the repo is a database problem, not news
const PATH_RE = /^(tools|agents)\/([a-z0-9][a-z0-9-]*)\.json$/

export class ExportRefused extends Error {}

/** Pure. existing: Map<path, text> of the files in the repo. Returns what to write, or throws ExportRefused. */
export function plan(payload, existing) {
  const refuse = (m) => { throw new ExportRefused(m) }
  if (!payload || typeof payload !== "object" || !Array.isArray(payload.files)) refuse("export has no files list")
  if (payload.count !== payload.files.length) refuse(`export says ${payload.count} files but holds ${payload.files.length}`)
  const seen = new Set()
  const incoming = new Map()
  for (const f of payload.files) {
    const m = f && typeof f.path === "string" ? PATH_RE.exec(f.path) : null
    if (!m) refuse(`bad file path: ${JSON.stringify(f?.path)}`)
    if (seen.has(f.path)) refuse(`duplicate file: ${f.path}`)
    seen.add(f.path)
    if (typeof f.json !== "string" || !f.json.endsWith("\n") || f.json.includes("\r")) refuse(`bad file text: ${f.path}`)
    let o
    try { o = JSON.parse(f.json) } catch { refuse(`not JSON: ${f.path}`) }
    const type = m[1] === "tools" ? "tool" : "agent"
    if (!o || typeof o !== "object" || o.slug !== m[2] || o.type !== type || typeof o.name !== "string" || !o.name.trim()) refuse(`file does not match its path: ${f.path}`)
    if (Object.keys(o).length < 6) refuse(`file has almost no fields: ${f.path}`)
    incoming.set(f.path, f.json)
  }
  const inRepo = [...existing.keys()].filter((p) => PATH_RE.test(p))
  if (inRepo.length && incoming.size < inRepo.length * MIN_SHARE_OF_REPO) refuse(`export has ${incoming.size} items but the repo has ${inRepo.length}`)
  const write = []
  for (const [p, json] of incoming) if (existing.get(p) !== json) write.push({ path: p, isNew: !existing.has(p), json })
  const counted = write.filter((w) => w.isNew || !onlyRoutineChange(existing.get(w.path), w.json)).length
  if (counted > MAX_CHANGED) refuse(`${counted} files would change beyond routine star counts (${write.length} in all, limit ${MAX_CHANGED}); needs a person to look`)
  const notInExport = inRepo.filter((p) => !incoming.has(p))
  return { write, notInExport }
}

function readRepo(dir) {
  const map = new Map()
  for (const d of ["tools", "agents"]) {
    const full = path.join(dir, d)
    if (!fs.existsSync(full)) continue
    for (const n of fs.readdirSync(full)) if (n.endsWith(".json")) map.set(`${d}/${n}`, fs.readFileSync(path.join(full, n), "utf8"))
  }
  return map
}

function main() {
  const [exportFile, repoDir] = process.argv.slice(2)
  if (!exportFile || !repoDir) { console.error("usage: node scripts/apply-export.mjs <export.json> <repo folder>"); process.exit(2) }
  const payload = JSON.parse(fs.readFileSync(exportFile, "utf8"))
  let result
  try { result = plan(payload, readRepo(repoDir)) } catch (e) {
    if (e instanceof ExportRefused) { console.error(`REFUSED, nothing written: ${e.message}`); process.exit(1) }
    throw e
  }
  for (const w of result.write) {
    fs.mkdirSync(path.dirname(path.join(repoDir, w.path)), { recursive: true })
    fs.writeFileSync(path.join(repoDir, w.path), w.json)
  }
  const added = result.write.filter((w) => w.isNew).length
  console.log(`OK: ${result.write.length - added} updated, ${added} new, ${result.notInExport.length} left alone (not in today's export)`)
  for (const p of result.notInExport) console.log(`  kept, not deleted: ${p}`)
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) main()
