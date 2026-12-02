// Builds ONE file with every item of this repo (2026-12-01). No dependencies, plain Node.
//
//   node scripts/build-snapshot.mjs <repo folder> <out folder> <tag>
//
// It reads ONLY the item files already in this repo (tools/*.json, agents/*.json), so the snapshot can never hold a field
// that the repo does not already show. It writes two files into <out folder>:
//   intelloro-data-<tag>.json   {schemaVersion, tag, license, attribution, counts, items:[...]}  (tools first, then agents, by slug)
//   intelloro-data.json         the same bytes under a name that never changes (for /releases/latest/download/ links)
//   intelloro-data.jsonl        one item per line, same order (the format Hugging Face reads)
//   SHA256SUMS.txt              the checksum of each of the three files
// The whole run stops, writing nothing, if any file looks wrong (not JSON, wrong type/slug for its path, duplicate, empty repo).
import fs from "node:fs"
import path from "node:path"
import crypto from "node:crypto"
import { pathToFileURL } from "node:url"

export class SnapshotRefused extends Error {}
const FILE_RE = /^([a-z0-9][a-z0-9-]*)\.json$/
const TAG_RE = /^[0-9]{4}-[0-9]{2}-[0-9]{2}(-[0-9]+)?$/
export const MIN_ITEMS = 100 // a repo with fewer files than this is broken or the wrong folder, not a snapshot

/** Pure. files: [{path:"tools/x.json", text}]. Returns {fileName, text, counts}. Throws SnapshotRefused. */
export function buildSnapshot(files, tag) {
  const refuse = (m) => { throw new SnapshotRefused(m) }
  if (!TAG_RE.test(String(tag))) refuse(`bad tag (use YYYY-MM-DD or YYYY-MM-DD-N): ${tag}`)
  const items = []
  const seen = new Set()
  for (const f of files) {
    const m = /^(tools|agents)\/(.+)$/.exec(f.path)
    const n = m ? FILE_RE.exec(m[2]) : null
    if (!m || !n) refuse(`unexpected file: ${f.path}`)
    if (seen.has(f.path)) refuse(`duplicate file: ${f.path}`)
    seen.add(f.path)
    let o
    try { o = JSON.parse(f.text) } catch { refuse(`not JSON: ${f.path}`) }
    const type = m[1] === "tools" ? "tool" : "agent"
    if (!o || typeof o !== "object" || Array.isArray(o) || o.schemaVersion !== 1 || o.type !== type || o.slug !== n[1] || typeof o.name !== "string" || !o.name.trim())
      refuse(`file does not match its path: ${f.path}`)
    items.push({ type, slug: n[1], o })
  }
  if (items.length < MIN_ITEMS) refuse(`only ${items.length} item files found (need at least ${MIN_ITEMS}): wrong folder?`)
  items.sort((a, b) => (a.type === b.type ? (a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0) : a.type === "tool" ? -1 : 1))
  const tools = items.filter((i) => i.type === "tool").length
  const snapshot = {
    schemaVersion: 1,
    tag,
    license: "CC BY 4.0 (https://creativecommons.org/licenses/by/4.0/)",
    attribution: "Intelloro (intelloro.com), with a link to the item page",
    counts: { tools, agents: items.length - tools, total: items.length },
    items: items.map((i) => i.o),
  }
  const jsonl = items.map((i) => JSON.stringify(i.o)).join("\n") + "\n"
  return { fileName: `intelloro-data-${tag}.json`, text: JSON.stringify(snapshot, null, 2) + "\n", jsonl, counts: snapshot.counts }
}

function readRepo(repo) {
  const out = []
  for (const dir of ["tools", "agents"]) {
    const d = path.join(repo, dir)
    if (!fs.existsSync(d)) throw new SnapshotRefused(`missing folder: ${dir}`)
    for (const name of fs.readdirSync(d).sort()) out.push({ path: `${dir}/${name}`, text: fs.readFileSync(path.join(d, name), "utf8") })
  }
  return out
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const [repo, outDir, tag] = process.argv.slice(2)
  try {
    if (!repo || !outDir || !tag) throw new SnapshotRefused("usage: node scripts/build-snapshot.mjs <repo folder> <out folder> <tag>")
    const s = buildSnapshot(readRepo(repo), tag)
    // read it back and check it before saying OK
    const back = JSON.parse(s.text)
    if (back.items.length !== s.counts.total) throw new SnapshotRefused("self-check failed: item count differs")
    const lines = s.jsonl.trimEnd().split("\n")
    if (lines.length !== s.counts.total || lines.some((l, i) => JSON.stringify(JSON.parse(l)) !== JSON.stringify(back.items[i]))) throw new SnapshotRefused("self-check failed: jsonl differs from json")
    fs.mkdirSync(outDir, { recursive: true })
    const outputs = [[s.fileName, s.text], ["intelloro-data.json", s.text], ["intelloro-data.jsonl", s.jsonl]]
    const sums = []
    for (const [name, text] of outputs) {
      fs.writeFileSync(path.join(outDir, name), text)
      sums.push(`${crypto.createHash("sha256").update(text).digest("hex")}  ${name}`)
    }
    fs.writeFileSync(path.join(outDir, "SHA256SUMS.txt"), sums.join("\n") + "\n")
    console.log(`OK: ${s.counts.tools} tools, ${s.counts.agents} agents -> ${s.fileName}, intelloro-data.json, intelloro-data.jsonl (${(Buffer.byteLength(s.text) / 1024).toFixed(0)} KB json, sha256 ${sums[0].slice(0, 12)}...)`)
  } catch (e) {
    if (!(e instanceof SnapshotRefused)) throw e
    console.error(`REFUSED, nothing written: ${e.message}`)
    process.exit(1)
  }
}
