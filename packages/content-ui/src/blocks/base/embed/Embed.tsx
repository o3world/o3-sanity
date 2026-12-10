import type { BaseProps } from '@o3/content-runtime/blocks'
import { fileUrl } from '@o3/sanity/file'
import { VideoPlayer } from '@o3/ui'
import { stegaClean } from '@sanity/client/stega'

import { posterUrl } from '../../../SanityImage'
import { toEmbedSrc } from '../../../portable-text/embedSrc'

export type EmbedProps = BaseProps<'embed'> & { className?: string }

/**
 * A video in the flow, in a layout column or a Portable Text body: an uploaded
 * file in the browser's own player, or a link in its host's. A file beside a
 * link is the one that plays, as the form says.
 */
export function Embed({
  url,
  file,
  poster,
  closedCaptions,
  autoplay,
  caption,
  className,
}: EmbedProps) {
  const src = fileUrl(file)
  if (!src && !url) return null
  // An attribute, not rendered text: stega's payload would be announced.
  const name = stegaClean(caption)
  return (
    <figure className={className}>
      {src ? (
        <VideoPlayer
          src={src}
          title={name || 'Video'}
          poster={posterUrl(poster)}
          closedCaptions={fileUrl(closedCaptions) ?? undefined}
          autoplay={autoplay ?? false}
        />
      ) : (
        <div className="rounded-card bg-ink aspect-video overflow-hidden">
          <iframe
            src={toEmbedSrc(url!)}
            title={name || 'Embedded media'}
            className="h-full w-full"
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
            allowFullScreen
          />
        </div>
      )}
      {caption ? <figcaption className="text-fg-subtle mt-3 text-sm">{caption}</figcaption> : null}
    </figure>
  )
}
