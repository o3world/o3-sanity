import { describe, expect, it } from 'vitest'

import { linkRewrites, terminalHref } from './terminalLinks'

describe('terminalHref', () => {
  it('drops a trailing slash the site would 308 away', () => {
    expect(terminalHref('/contact/')).toEqual({ href: '/contact', collapsed: false })
  })

  it('follows a redirect to its terminal, keeping the slug', () => {
    expect(terminalHref('/perspectives/digital-accessibility-resources/')).toEqual({
      href: '/insights/digital-accessibility-resources',
      collapsed: false,
    })
  })

  it('keeps the hash and query the link carried', () => {
    expect(terminalHref('/work/?x=1#feed')).toEqual({ href: '/work?x=1#feed', collapsed: false })
  })

  it('makes an absolute link to this site relative', () => {
    expect(terminalHref('https://www.o3world.com/about/')).toEqual({
      href: '/about',
      collapsed: false,
    })
    expect(terminalHref('http://o3world.com/news/why-1682-and-why-not-forge')?.href).toBe(
      '/insights/innovation-conference',
    )
  })

  it('flags a redirect that lands a specific page on an index', () => {
    expect(terminalHref('/about/team/mike-gadsby')).toEqual({ href: '/about', collapsed: true })
    expect(terminalHref('/innovation-programs')).toEqual({ href: '/solutions', collapsed: true })
  })

  it('does not flag a redirect to a section of a page', () => {
    expect(terminalHref('/careers')).toEqual({ href: '/about#careers', collapsed: false })
  })

  it('matches a source whatever its case, as Next does', () => {
    expect(terminalHref('/Perspectives/Digital-Accessibility-Resources/')?.href).toBe(
      '/insights/Digital-Accessibility-Resources',
    )
  })

  it('leaves alone a link that already resolves, and anything external', () => {
    expect(terminalHref('/about')).toBeNull()
    expect(terminalHref('/')).toBeNull()
    expect(terminalHref('https://example.com/a/')).toBeNull()
    expect(terminalHref('mailto:hello@o3world.com')).toBeNull()
    expect(terminalHref('#feed')).toBeNull()
    expect(terminalHref('//cdn.example.com/x/')).toBeNull()
  })
})

describe('linkRewrites', () => {
  it('finds every href in a document, at its path', () => {
    const doc = {
      _id: 'insight-1',
      body: [{ _type: 'block', markDefs: [{ _key: 'k1', _type: 'link', href: '/contact/' }] }],
      cta: { _type: 'button', href: '/about' },
    }
    expect(linkRewrites(doc)).toEqual([
      {
        path: 'body[0].markDefs[_key=="k1"].href',
        from: '/contact/',
        to: '/contact',
        collapsed: false,
      },
    ])
  })
})
