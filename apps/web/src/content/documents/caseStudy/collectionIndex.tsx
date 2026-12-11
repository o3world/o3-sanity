import { CASE_STUDIES_PAGE_QUERY, COLLECTION_INDEX_QUERY } from '@o3/sanity/queries'
import { collectionPrefixes } from '@o3/sanity/brand'
import type {
  CASE_STUDIES_PAGE_QUERY_RESULT,
  COLLECTION_INDEX_QUERY_RESULT,
} from '@o3/sanity/types/generated'

import { getBaseUrl } from '@o3/content-runtime/base-url'
import { defineIndexType, type IndexRendererProps } from '@o3/content-runtime/routes'
import type { DocumentSeo } from '@o3/content-runtime/seo'

import { Blocks } from '@/content/blocks/Blocks'
import { JsonLd } from '@/content/structuredData/JsonLd'
import { breadcrumbs } from '@/content/structuredData/schema'

import { CaseStudyIndexSkeleton } from './CaseStudyIndexSkeleton'
import { CaseStudyIndexView } from './CaseStudyIndexView'

type Props = IndexRendererProps<typeof CASE_STUDIES_PAGE_QUERY>

const SEO = {
  title: 'Work',
  description:
    'The work, framed around the second problem — the deeper one we found, not the deliverable.',
  // The prefix each page of the index builds its own canonical from. The
  // breadcrumb names the unpaginated index.
  path: collectionPrefixes().caseStudy,
} satisfies DocumentSeo

/**
 * One slot's worth of authored bands — the same shape as `InsightIndexChrome`
 * and outside the feed's boundary for the same reason: the hero prerenders
 * into the shell instead of arriving with the feed at a different height
 * than its stand-in.
 */
function CaseStudyIndexChrome({ document, slot }: { document: unknown; slot: 'above' | 'below' }) {
  const chrome = document as COLLECTION_INDEX_QUERY_RESULT
  const field = slot === 'above' ? 'sectionsAbove' : 'sectionsBelow'
  const blocks = chrome?.[field] ?? []
  if (!chrome || blocks.length === 0) return null
  return (
    <Blocks
      blocks={blocks}
      documentId={chrome._id}
      documentType="collectionIndex"
      fieldPath={field}
    />
  )
}

function CaseStudyIndexRenderer({ pagination, ...rest }: Props) {
  // Q widens to string at this site (TS#33304); cast back to the typed
  // query result for the view.
  const data = rest as unknown as NonNullable<CASE_STUDIES_PAGE_QUERY_RESULT>

  return (
    <>
      <JsonLd data={breadcrumbs(getBaseUrl(), [{ name: SEO.title, path: SEO.path }])} />
      <CaseStudyIndexView items={data.items} pagination={pagination} />
    </>
  )
}

/**
 * The /work index — #43. Same shape as `insightIndex`: no backing
 * document, `{items, total}` from the query, static metadata.
 *
 * **Nine per page**, not twelve. The cards are full-width 1248 × 550 bands
 * rather than a three-up grid, so a page of twelve is roughly 7000px of
 * scrolling. Nine is three screens' worth at the frame's card height.
 */
export const caseStudyIndex = defineIndexType({
  itemTypes: ['caseStudy'],
  query: CASE_STUDIES_PAGE_QUERY,
  pageSize: 9,
  document: {
    type: 'collectionIndex',
    query: COLLECTION_INDEX_QUERY,
    params: { collection: 'caseStudy' },
  },
  chrome: CaseStudyIndexChrome,
  renderer: CaseStudyIndexRenderer,
  fallback: <CaseStudyIndexSkeleton />,
  seo: SEO,
  // The Work frame — hero `1634:1181`, grid `1634:1186`, mobile `1906:851`.
  // Recorded here so the two collection indexes state their provenance the
  // same way, and so "/insights is provisional" reads as a difference
  // between them rather than as the norm (#49).
  migration: { figmaNode: '1634:1167' },
})
