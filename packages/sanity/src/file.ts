import { clientConfig } from './client'

/** `file-<hash>-<ext>` — a file asset id's full shape. */
const FILE_ID = /^file-([a-f0-9]+)-([a-z0-9]+)$/i

function parseFile(source: unknown): { hash: string; extension: string } | null {
  const ref = (source as { asset?: { _ref?: unknown } | null } | null | undefined)?.asset?._ref
  const match = typeof ref === 'string' ? FILE_ID.exec(ref) : null
  if (!match?.[1] || !match[2]) return null
  return { hash: match[1], extension: match[2].toLowerCase() }
}

/** The extension an uploaded file carries in its asset id, or `null` when there is no file. */
export function fileExtension(source: unknown): string | null {
  return parseFile(source)?.extension ?? null
}

/**
 * An uploaded file's address on Sanity's CDN, built from the reference alone so
 * no query has to expand it. `null` when there is no file to point at.
 */
export function fileUrl(source: unknown): string | null {
  const file = parseFile(source)
  if (!file) return null
  const { projectId, dataset } = clientConfig
  return `https://cdn.sanity.io/files/${projectId}/${dataset}/${file.hash}.${file.extension}`
}
