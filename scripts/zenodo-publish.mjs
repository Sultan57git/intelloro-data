// Publishes the weekly snapshot release to Zenodo as a new version of ONE record, so each release gets a DOI (2026-12-03).
// No dependencies, plain Node 18+.
//
//   ZENODO_TOKEN=... node scripts/zenodo-publish.mjs <out folder> <tag> [--draft-only]
//
// Safety rules:
//  - Uploads ONLY the snapshot files built from this repo's public tools/ and agents/ files (the same files as the
//    GitHub release). Those never hold sign-in-only fields or Proof Ledger data. Any other file name is refused.
//  - Touches ONLY records whose title starts with TITLE_PREFIX; the account's other records (e.g. ProtocolProbe) are
//    never read for writing, versioned or changed.
//  - A version whose tag is already on Zenodo is not published twice.
//  - Never prints the token. Sends a User-Agent: Zenodo answers 403 to a request without one.
import fs from "node:fs"
import path from "node:path"
import { pathToFileURL } from "node:url"

const API = "https://zenodo.org/api"
export const TITLE_PREFIX = "Intelloro data"
export const ALLOWED_FILES = ["intelloro-data.json", "intelloro-data.jsonl", "item.schema.json", "SHA256SUMS.txt"]
const TAG_RE = /^[0-9]{4}-[0-9]{2}-[0-9]{2}(-[0-9]+)?$/

export function metadata(tag) {
  return {
    title: `${TITLE_PREFIX}: open facts about AI tools and AI agents (${tag})`,
    upload_type: "dataset",
    description:
      "<p>One record per AI tool and AI agent listed on <a href=\"https://intelloro.com\">intelloro.com</a>, with the facts each " +
      "vendor publishes about it: category, pricing type, platforms, deployment, API and SDK access, sign-in options and links. " +
      "A field that is missing means the vendor's pages did not state it; it is not a \"no\".</p>" +
      "<p>Files: intelloro-data.json (all items), intelloro-data.jsonl (one item per line), item.schema.json (field types), " +
      "SHA256SUMS.txt. Corrections are made on GitHub (ai-tools-and-agents/data), never here. " +
      "Free to use under CC BY 4.0: credit \"Intelloro (intelloro.com)\" with a link to the item page.</p>",
    creators: [{ name: "Intelloro" }],
    access_right: "open",
    license: "cc-by-4.0",
    version: tag,
    publication_date: new Date().toISOString().slice(0, 10),
    keywords: ["AI tools", "AI agents", "directory", "open data", "pricing", "platforms", "API access"],
    related_identifiers: [
      { identifier: "https://github.com/ai-tools-and-agents/data", relation: "isSupplementTo", resource_type: "dataset" },
      { identifier: "https://intelloro.com/open-data", relation: "isDocumentedBy" },
    ],
  }
}

async function call(token, method, url, body, raw) {
  // Zenodo answers 500/502/503 now and then; a call is tried up to 3 times (2026-12-03).
  for (let attempt = 1; ; attempt++) {
    try { return await callOnce(token, method, url, body, raw) } catch (e) {
      if (attempt >= 3 || !/ -> 5[0-9][0-9] /.test(e.message)) throw e
      await new Promise((r) => setTimeout(r, 5000 * attempt))
    }
  }
}

async function callOnce(token, method, url, body, raw) {
  const res = await fetch(url.startsWith("http") ? url : API + url, {
    method,
    headers: { "User-Agent": "intelloro-data-sync/1.0 (+https://intelloro.com)", Authorization: `Bearer ${token}`, ...(raw ? { "Content-Type": "application/octet-stream" } : body ? { "Content-Type": "application/json" } : {}) },
    body: raw ? body : body ? JSON.stringify(body) : undefined,
  })
  const text = await res.text()
  let json = null
  try { json = text ? JSON.parse(text) : null } catch { /* not JSON */ }
  if (!res.ok) throw new Error(`${method} ${url.replace(/access_token=[^&]+/, "")} -> ${res.status} ${(json && (json.message || JSON.stringify(json.errors))) || text.slice(0, 200)}`)
  return json
}

const ours = (d) => typeof d?.title === "string" && d.title.startsWith(TITLE_PREFIX) || typeof d?.metadata?.title === "string" && d.metadata.title.startsWith(TITLE_PREFIX)

export async function publish(outDir, tag, token, { draftOnly = false } = {}) {
  if (!TAG_RE.test(String(tag))) throw new Error(`bad tag: ${tag}`)
  const files = ALLOWED_FILES.filter((f) => fs.existsSync(path.join(outDir, f)))
  if (!files.includes("intelloro-data.jsonl")) throw new Error("snapshot missing: intelloro-data.jsonl")
  const all = (await call(token, "GET", "/deposit/depositions?size=100")).filter(ours)
  if (all.some((d) => d.submitted && d.metadata?.version === tag)) { console.log(`Zenodo already has version ${tag}: nothing to do`); return null }

  const published = all.filter((d) => d.submitted).sort((a, b) => b.id - a.id)[0]
  let draft = all.find((d) => !d.submitted && (!published || d.conceptrecid === published.conceptrecid))
  if (!draft && published) {
    const nv = await call(token, "POST", `/deposit/depositions/${published.id}/actions/newversion`)
    draft = await call(token, "GET", nv.links.latest_draft)
  }
  if (!draft) draft = await call(token, "POST", "/deposit/depositions", {})
  draft = await call(token, "GET", `/deposit/depositions/${draft.id}`)

  // Same-name files are replaced by the bucket PUT below (Zenodo's DELETE on draft files answered 500 on 2026-12-03);
  // only a file we would not upload again is removed.
  for (const f of draft.files || []) if (!files.includes(f.filename)) await call(token, "DELETE", `/deposit/depositions/${draft.id}/files/${f.id}`)
  for (const f of files) await call(token, "PUT", `${draft.links.bucket}/${encodeURIComponent(f)}`, fs.readFileSync(path.join(outDir, f)), true)
  await call(token, "PUT", `/deposit/depositions/${draft.id}`, { metadata: metadata(tag) })
  if (draftOnly) { console.log(`Draft ${draft.id} ready (not published): ${files.join(", ")}`); return draft.id }
  const done = await call(token, "POST", `/deposit/depositions/${draft.id}/actions/publish`)
  console.log(`Published Zenodo version ${tag}: DOI ${done.doi} (all versions: ${done.conceptdoi})`)
  return done.doi
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const [outDir, tag] = process.argv.slice(2)
  const token = process.env.ZENODO_TOKEN
  if (!token) { console.log("ZENODO_TOKEN is not set: skipped"); process.exit(0) }
  publish(outDir, tag, token, { draftOnly: process.argv.includes("--draft-only") }).catch((e) => { console.error(`Zenodo failed: ${e.message}`); process.exit(1) })
}
