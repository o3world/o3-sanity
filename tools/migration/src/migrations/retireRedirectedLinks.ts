/**
 * Targeted migration — every internal `href` that answers with a redirect is
 * rewritten to where the redirect lands.
 *
 * A link to `/about/` or `/perspectives/<slug>` still works, but each one costs
 * the visitor a round trip and tells a crawler the site links to URLs it has
 * retired. The terminal comes from `terminalLinks.ts`: trailing slash dropped,
 * then the redirect table the app serves. A link to this site written
 * absolute becomes relative. Hash and query survive.
 *
 * **Only the `href` is overwritten**, and only where its terminal differs. A
 * rerun is a no-op, because a terminal resolves to itself.
 *
 * **A collapsing redirect is reported, not written.** A team bio that now
 * redirects to `/about`, or a retired case study that lands on `/work`, is a
 * link whose text promises a page that no longer exists; whether to drop it or
 * point it somewhere new is an editor's call.
 *
 * **`migration.locked` applies.** The new value comes from the redirect table,
 * a source outside the document, so a locked document is listed and left.
 *
 *   pnpm --filter @o3/migration retire-redirected-links                 # report only
 *   pnpm --filter @o3/migration retire-redirected-links -- --apply      # write
 *
 * Read-only unless `--apply`. It refuses any dataset but `development` without
 * `--dataset <name>` spelled out.
 */
import { getCliClient } from 'sanity/cli'

import { linkRewrites, type LinkRewrite } from './terminalLinks'

const client = getCliClient({ apiVersion: '2026-07-01' })

const argv = process.argv.slice(2)
const apply = argv.includes('--apply')
const namedDataset = argv[argv.indexOf('--dataset') + 1]

type Row = { _id: string; _rev: string; _type: string; migration?: { locked?: boolean } }

// Published documents and drafts; release versions and system documents are
// someone else's.
const QUERY = /* groq */ `*[!(_id in path("versions.**")) && !(_id in path("_.**"))]`

async function main() {
  const dataset = client.config().dataset
  if (dataset !== 'development' && namedDataset !== dataset) {
    throw new Error(
      `refusing to touch "${dataset}" — pass --dataset ${dataset} to say so out loud, ` +
        `or run \`pnpm dataset development\` first.`,
    )
  }

  const docs = await client.fetch<Row[]>(QUERY)
  console.log(`${client.config().projectId}/${dataset} — ${docs.length} documents read\n`)

  const todo: Array<{ doc: Row; rewrites: LinkRewrite[] }> = []
  let collapsedCount = 0
  let lockedCount = 0

  for (const doc of docs) {
    const all = linkRewrites(doc)
    if (all.length === 0) continue
    const label = `${doc._type} ${doc._id}`
    for (const r of all.filter((r) => r.collapsed)) {
      collapsedCount++
      console.log(`  leave  ${label} — ${r.from} → ${r.to} (lands on an index)`)
    }
    const rewrites = all.filter((r) => !r.collapsed)
    if (rewrites.length === 0) continue
    if (doc.migration?.locked) {
      lockedCount += rewrites.length
      for (const r of rewrites) console.log(`  locked ${label} — ${r.from} → ${r.to}`)
      continue
    }
    for (const r of rewrites)
      console.log(`  ${apply ? 'write' : 'would'}  ${label} — ${r.from} → ${r.to}`)
    todo.push({ doc, rewrites })
  }

  const linkCount = todo.reduce((n, t) => n + t.rewrites.length, 0)
  console.log(
    `\n${linkCount} link(s) in ${todo.length} document(s) to rewrite; ` +
      `${collapsedCount} left for an editor; ${lockedCount} in locked documents.`,
  )
  if (!apply) {
    console.log('Re-run with --apply.')
    return
  }
  if (todo.length === 0) {
    console.log('nothing to do')
    return
  }

  // One transaction, each patch pinned to the revision it was computed from:
  // an edit that landed in between fails the batch instead of being clobbered.
  const tx = todo.reduce(
    (acc, { doc, rewrites }) =>
      acc.patch(doc._id, (patch) =>
        patch.ifRevisionId(doc._rev).set(Object.fromEntries(rewrites.map((r) => [r.path, r.to]))),
      ),
    client.transaction(),
  )
  await tx.commit()
  console.log(`wrote ${todo.length} document(s) to ${dataset}`)
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error)
  process.exit(1)
})
