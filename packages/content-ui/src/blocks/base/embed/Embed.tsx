import type { BaseProps } from '@o3/content-runtime/blocks'
import { fileUrl } from '@o3/sanity/file'
import { cn, VideoPlayer } from '@o3/ui'
import { stegaClean } from '@sanity/client/stega'

import { posterUrl } from '../../../SanityImage'
import { toEmbedSrc } from '../../../portable-text/embedSrc'

export type EmbedProps = BaseProps<'embed'> & { className?: string }

/**
 * The sizes past the text column, centred on it. They apply only inside a
 * `@container/article` (the bands that hold an article body), so a video in a
 * layout column keeps to its column. `100cqw` is that band between its gutters.
 * The height term keeps a 16:9 frame clear of the pinned nav on a short screen.
 */
const BREAKOUT =
  '[--embed-width:max(100%,min(var(--embed-cap),100cqw,(100svh-var(--spacing-nav-pinned)-96px)*16/9))] @article/article:my-16 @article/article:ml-[calc(50%-var(--embed-width)/2)] @article/article:w-(--embed-width)'

const SIZE = {
  default: undefined,
  large: `[--embed-cap:var(--container-content)] ${BREAKOUT}`,
  huge: `[--embed-cap:var(--container-canvas)] ${BREAKOUT}`,
}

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
  size,
  className,
}: EmbedProps) {
  const src = fileUrl(file)
  if (!src && !url) return null
  // An attribute, not rendered text: stega's payload would be announced.
  const name = stegaClean(caption)
  const breakout = SIZE[stegaClean(size) ?? 'default']
  return (
    <figure className={cn(className, breakout) || undefined}>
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
      {caption ? (
        <figcaption
          className={cn(
            'text-fg-subtle mt-3 text-sm',
            breakout && '@article/article:max-w-article @article/article:mx-auto',
          )}
        >
          {caption}
        </figcaption>
      ) : null}
    </figure>
  )
}
