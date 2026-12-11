import type { Meta, StoryObj } from '@storybook/nextjs-vite'

import { expect, within } from 'storybook/test'

import { seedImage } from '../../../testing/seedContent'

import { Embed } from './Embed'

/**
 * A video in the flow: a pasted URL in a 16:9 iframe, or an uploaded file in the
 * browser's own player (`UI/VideoPlayer` holds how a file plays).
 *
 * For a URL the block's real work is `toEmbedSrc` — a YouTube or Vimeo **page** URL is
 * what an editor actually pastes, and neither is embeddable as-is. The rewrite
 * is unit-tested in `portable-text/embedSrc.test.ts`; the URL stories below
 * are its shapes to look at, and a change to it shows up here as a black box
 * rather than a video.
 *
 * The iframe's `title` falls back to "Embedded media" when there is no
 * caption. That fallback is an accessibility requirement, not a nicety — an
 * untitled iframe is an axe violation, so `NoCaption` is the story that keeps
 * it honest.
 *
 * These stories hit the network, so `NoCaption` is the only iframe story the
 * test run mounts; the rest are tagged `!test` and stay for viewing. A blocked
 * or offline run leaves an empty player box, which is fine: what is under test
 * is the frame and the title, not YouTube.
 */
const meta = {
  title: 'Content/Blocks/Base/Embed',
  component: Embed,
  parameters: { layout: 'padded' },
} satisfies Meta<typeof Embed>

export default meta
type Story = StoryObj<typeof meta>

/** A `youtube.com/watch?v=` page URL — rewritten to `/embed/<id>`. */
export const YouTube: Story = {
  tags: ['!test'],
  args: {
    url: 'https://www.youtube.com/watch?v=aqz-KE-bpKQ',
    caption: 'Big Buck Bunny, standing in for a case-study film.',
  },
}

/** The `youtu.be/<id>` short form — the same rewrite by a different path. */
export const YouTubeShortLink: Story = {
  tags: ['!test'],
  args: { url: 'https://youtu.be/aqz-KE-bpKQ', caption: 'The short-link form.' },
}

/** A Vimeo page URL — rewritten to `player.vimeo.com/video/<id>`. */
export const Vimeo: Story = {
  tags: ['!test'],
  args: { url: 'https://vimeo.com/76979871', caption: 'Vimeo’s own demo reel.' },
}

/** No caption: the iframe still needs a title, and takes the fallback. */
export const NoCaption: Story = {
  args: { url: 'https://www.youtube.com/watch?v=aqz-KE-bpKQ' },
}

/**
 * An already-embeddable URL passes straight through — the escape hatch for a
 * provider `toEmbedSrc` has never heard of.
 */
export const PassThrough: Story = {
  tags: ['!test'],
  args: {
    url: 'https://player.vimeo.com/video/76979871',
    caption: 'Already a player URL; nothing to rewrite.',
  },
}

const file = (extension: string) => ({
  _type: 'file' as const,
  asset: {
    _type: 'reference' as const,
    _ref: `file-02d4451aea1340dd1514ec3c6322bfa40e2b5f87-${extension}`,
  },
})

/**
 * An uploaded file, played from Sanity's CDN. The asset is not a real upload:
 * with a poster the player fetches nothing until it is played.
 */
export const UploadedFile: Story = {
  args: {
    file: file('mp4') as never,
    poster: seedImage('tools/migration/data/seed/assets/insight-weekend-hero.png') as never,
    caption: 'A clip uploaded in the Studio.',
  },
  play: async ({ canvasElement }) => {
    const video = canvasElement.querySelector('video')!
    await expect(video.src).toMatch(/^https:\/\/cdn\.sanity\.io\/files\/.+\.mp4$/)
    await expect(video.poster).toMatch(/^https:\/\/cdn\.sanity\.io\/images\//)
    await expect(video).toHaveAccessibleName('A clip uploaded in the Studio.')
    await expect(canvasElement.querySelector('iframe')).toBeNull()
    await expect(within(canvasElement).getByText('A clip uploaded in the Studio.')).toBeVisible()
  },
}

/** A file beside a link: the file plays, as the form tells the editor. */
export const FileBesideLink: Story = {
  args: { ...UploadedFile.args, url: 'https://youtu.be/aqz-KE-bpKQ' },
  play: UploadedFile.play,
}

/** A 16:9 frame this wide stays 128px clear of the screen's height. */
const heightCap = () => ((window.innerHeight - 128) * 16) / 9

/**
 * The three sizes in an article band. Default fills the 822px text column;
 * Large and Huge extend past it, evenly on both sides, up to the gutters.
 */
export const Sizes: Story = {
  parameters: { layout: 'fullscreen' },
  render: () => (
    <div className="px-gutter @container/article bg-white">
      <div className="max-w-article mx-auto" data-testid="column">
        {(['default', 'large', 'huge'] as const).map((size) => (
          <Embed key={size} {...UploadedFile.args} size={size} className="my-10" />
        ))}
      </div>
    </div>
  ),
  play: async ({ canvas, canvasElement }) => {
    const column = canvas.getByTestId('column').getBoundingClientRect()
    const gutter = parseFloat(
      getComputedStyle(canvas.getByTestId('column').parentElement!).paddingLeft,
    )
    const band = document.documentElement.clientWidth - 2 * gutter
    const boxes = [...canvasElement.querySelectorAll('video')].map((v) => v.getBoundingClientRect())
    const expected = [1034, 1248].map((cap) =>
      Math.max(column.width, Math.min(cap, band, heightCap())),
    )
    for (const [index, width] of [column.width, ...expected].entries()) {
      const box = boxes[index]!
      await expect(box.width).toBeCloseTo(width, 0)
      await expect(box.left + box.width / 2).toBeCloseTo(column.left + column.width / 2, 0)
    }
    for (const line of canvasElement.querySelectorAll('figcaption')) {
      await expect(line.getBoundingClientRect().left).toBeCloseTo(column.left, 0)
    }
    await expect(document.documentElement.scrollWidth).toBe(document.documentElement.clientWidth)
  },
}

/** Outside an article band, Huge fills its column and goes no further. */
export const HugeInAColumn: Story = {
  render: () => (
    <div className="w-full" data-testid="column">
      <Embed {...UploadedFile.args} size="huge" />
    </div>
  ),
  play: async ({ canvas, canvasElement }) => {
    const column = canvas.getByTestId('column').getBoundingClientRect()
    const video = canvasElement.querySelector('video')!.getBoundingClientRect()
    const line = canvasElement.querySelector('figcaption')!.getBoundingClientRect()
    await expect(video.width).toBe(column.width)
    await expect(line.left).toBe(column.left)
  },
}

/** Neither a URL nor a file — the block renders nothing rather than an empty 16:9 hole. */
export const NoUrl: Story = {
  args: { url: undefined, caption: 'This caption should not appear.' },
}
