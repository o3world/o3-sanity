import { GENERATED_REDIRECTS } from '../../../../apps/web/src/lib/redirects.generated'

/**
 * Where an internal link ends up once the site has answered it: trailing
 * slash dropped, then the redirect table followed. The table is already
 * resolved to terminals, so one lookup is the whole chain.
 */

const SITE_ORIGIN = /^https?:\/\/(www\.)?o3world\.com(?=\/|$)/i

export interface TerminalHref {
  readonly href: string
  /**
   * The redirect lands a specific page on a broader one — a team bio on
   * `/about`, a retired case study on `/work`. Rewriting it would change what
   * the link text promises, so that call is an editor's.
   */
  readonly collapsed: boolean
}

function segments(path: string): string[] {
  return path.split('/').filter(Boolean)
}

/**
 * Next's reading of a source: literal segments matched without regard to
 * case, `:param`, a trailing `:param*`.
 */
function matchRule(path: string): string | undefined {
  const parts = segments(path)
  for (const { source, destination } of GENERATED_REDIRECTS) {
    const pattern = segments(source.replace(/\\\+/g, '+'))
    const params: Record<string, string> = {}
    const last = pattern.at(-1)
    const catchAll = last?.startsWith(':') && last.endsWith('*')
    const fixed = catchAll ? pattern.slice(0, -1) : pattern
    if (catchAll ? parts.length < fixed.length : parts.length !== fixed.length) continue
    const ok = fixed.every((part, i) => {
      if (part.startsWith(':')) {
        params[part.slice(1)] = parts[i]!
        return true
      }
      return part.toLowerCase() === parts[i]!.toLowerCase()
    })
    if (!ok) continue
    if (catchAll) params[last!.slice(1, -1)] = parts.slice(fixed.length).join('/')
    return destination.replace(/:([A-Za-z]+)\*?/g, (whole, name: string) =>
      // A URL's port is not a param.
      name in params ? params[name]! : whole,
    )
  }
  return undefined
}

export function terminalHref(href: string): TerminalHref | null {
  const relative = href.replace(SITE_ORIGIN, '') || '/'
  if (!relative.startsWith('/') || relative.startsWith('//')) return null

  const suffixAt = relative.search(/[?#]/)
  const path = suffixAt === -1 ? relative : relative.slice(0, suffixAt)
  const suffix = suffixAt === -1 ? '' : relative.slice(suffixAt)

  const trimmed = path.length > 1 ? path.replace(/\/+$/, '') : path
  const destination = matchRule(trimmed) ?? trimmed
  // A destination that carries its own fragment (`/about#careers`) keeps it.
  const next = destination.includes('#') ? destination : `${destination}${suffix}`
  if (next === href) return null

  // Collapsed: the page the link named is gone from the destination — its
  // last segment is not there, and no fragment points at a part of the page.
  const last = segments(trimmed).at(-1)?.toLowerCase()
  const to = segments(destination.replace(/[?#].*$/, '')).map((part) => part.toLowerCase())
  const collapsed =
    !/^https?:/.test(destination) &&
    !destination.includes('#') &&
    last !== undefined &&
    !to.includes(last)
  return { href: next, collapsed }
}

export interface LinkRewrite {
  /** A patch path into the document. */
  readonly path: string
  readonly from: string
  readonly to: string
  readonly collapsed: boolean
}

/** Every `href` in the document whose terminal differs from what it holds. */
export function linkRewrites(doc: unknown): LinkRewrite[] {
  const out: LinkRewrite[] = []
  const walk = (value: unknown, path: string) => {
    if (Array.isArray(value)) {
      value.forEach((item, i) => {
        const key = (item as { _key?: unknown } | null)?._key
        walk(item, `${path}[${typeof key === 'string' ? `_key=="${key}"` : i}]`)
      })
      return
    }
    if (!value || typeof value !== 'object') return
    for (const [field, child] of Object.entries(value)) {
      const at = path ? `${path}.${field}` : field
      if (field === 'href' && typeof child === 'string') {
        const terminal = terminalHref(child)
        if (terminal)
          out.push({ path: at, from: child, to: terminal.href, collapsed: terminal.collapsed })
      } else {
        walk(child, at)
      }
    }
  }
  walk(doc, '')
  return out
}
