import type { Meta, StoryObj } from '@storybook/nextjs-vite'
import { expect, spyOn, userEvent, waitFor, within } from 'storybook/test'

import { OrbitalMotionContext, type OrbitalMotionClock } from './motion-clock'
import { VideoPlayer } from './video-player'

/** Two seconds of an ffmpeg test pattern, inline so the stories play offline. */
const CLIP =
  'data:video/webm;base64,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'

/**
 * An uploaded video file. By default it is the browser's own player; with
 * `autoplay` it starts by itself, muted, looping and without controls, while it
 * is on screen. It holds still, with controls, under reduced motion.
 *
 * Tagged `vr:skip`: what is painted depends on the moment of the screenshot.
 */
const meta = {
  title: 'UI/VideoPlayer',
  component: VideoPlayer,
  tags: ['vr:skip'],
  parameters: { layout: 'padded' },
  args: { src: CLIP, title: 'A test pattern' },
} satisfies Meta<typeof VideoPlayer>

export default meta
type Story = StoryObj<typeof meta>

const videoIn = (canvasElement: HTMLElement) => canvasElement.querySelector('video')!

/** The browser's controls, waiting for the visitor. */
export const Controls: Story = {
  play: async ({ canvasElement }) => {
    const video = videoIn(canvasElement)
    await expect(video.controls).toBe(true)
    await expect(video.paused).toBe(true)
    await expect(video).toHaveAccessibleName('A test pattern')
    await expect(video.crossOrigin).toBeNull()
  },
}

/** A captions track loads cross-origin, so the video asks in CORS mode too. */
export const Captioned: Story = {
  args: { closedCaptions: 'data:text/vtt,WEBVTT%0A%0A00:00.000 --> 00:02.000%0AA test pattern' },
  play: async ({ canvasElement }) => {
    const video = videoIn(canvasElement)
    await expect(video.crossOrigin).toBe('anonymous')
    await expect(video.textTracks).toHaveLength(1)
  },
}

/** Runs without sound or controls. A click holds it and brings the controls, which then stay. */
export const Autoplay: Story = {
  args: { autoplay: true },
  play: async ({ canvasElement }) => {
    const video = videoIn(canvasElement)
    await waitFor(() => expect(video.paused).toBe(false))
    await expect(video.muted).toBe(true)
    await expect(video.loop).toBe(true)
    await expect(video.controls).toBe(false)
    await userEvent.click(video)
    await new Promise((resolve) => setTimeout(resolve, 300))
    await expect(video.paused).toBe(true)
    await expect(video.controls).toBe(true)
    // What the browser's own play button does.
    await video.play()
    await new Promise((resolve) => setTimeout(resolve, 300))
    await expect(video.paused).toBe(false)
    await expect(video.controls).toBe(true)
  },
}

/** A file that does not play leaves the controls up, not a still with no sign of trouble. */
export const AutoplayThatFails: Story = {
  args: { autoplay: true, src: 'data:video/mp4;base64,AAAA' },
  play: async ({ canvasElement }) => {
    await waitFor(() => expect(videoIn(canvasElement).controls).toBe(true))
  },
}

/** The same from the keyboard, on one button that keeps its focus. */
export const AutoplayFromTheKeyboard: Story = {
  args: { autoplay: true },
  play: async ({ canvasElement }) => {
    const video = videoIn(canvasElement)
    await waitFor(() => expect(video.paused).toBe(false))
    await userEvent.tab()
    const button = within(canvasElement).getByRole('button', {
      name: 'Pause video: A test pattern',
    })
    await expect(button).toHaveFocus()
    await userEvent.keyboard('{Enter}')
    await waitFor(() => expect(video.paused).toBe(true))
    await expect(button).toHaveAccessibleName('Play video: A test pattern')
    await userEvent.keyboard('{Enter}')
    await waitFor(() => expect(video.paused).toBe(false))
    await expect(button).toHaveFocus()
  },
}

/** Long enough for a media event to arrive and be answered. */
const settle = () => new Promise((resolve) => setTimeout(resolve, 300))

/** Covers or uncovers the page, as another tab or app does. */
const showPage = (visible: boolean) => {
  Object.defineProperty(document, 'visibilityState', {
    configurable: true,
    value: visible ? 'visible' : 'hidden',
  })
  document.dispatchEvent(new Event('visibilitychange'))
}
/** Uncovers the browser's own property again. */
const restorePage = () => {
  Reflect.deleteProperty(document, 'visibilityState')
}

/**
 * The browser pauses a clip on a visible page: it resumes without controls. A
 * second pause may be the visitor's, so it brings the controls and is kept.
 */
export const AutoplayPausedByTheBrowser: Story = {
  args: { autoplay: true },
  beforeEach: () => restorePage,
  play: async ({ canvasElement }) => {
    const video = videoIn(canvasElement)
    await waitFor(() => expect(video.paused).toBe(false))
    video.pause()
    await settle()
    await expect(video.paused).toBe(false)
    await expect(video.controls).toBe(false)
    video.pause()
    await settle()
    await expect(video.paused).toBe(true)
    await expect(video.controls).toBe(true)
    showPage(true)
    await settle()
    await expect(video.paused).toBe(true)
  },
}

/** A clip paused with the page hidden waits, and resumes when the page is back. */
export const AutoplayOnAHiddenPage: Story = {
  args: { autoplay: true },
  beforeEach: () => restorePage,
  play: async ({ canvasElement }) => {
    const video = videoIn(canvasElement)
    await waitFor(() => expect(video.paused).toBe(false))
    showPage(false)
    video.pause()
    await settle()
    await expect(video.paused).toBe(true)
    showPage(true)
    await settle()
    await expect(video.paused).toBe(false)
    await expect(video.controls).toBe(false)
  },
}

/**
 * With the controls up, a pause on a visible page is the visitor's and outlasts
 * a hidden page. One that comes as the page hides, on either side of the event,
 * is the browser's.
 */
export const AutoplayPausedByTheVisitor: Story = {
  args: { autoplay: true },
  beforeEach: () => restorePage,
  play: async ({ canvasElement }) => {
    const video = videoIn(canvasElement)
    const leaveAndReturn = async () => {
      showPage(false)
      await settle()
      showPage(true)
      await settle()
    }
    await waitFor(() => expect(video.paused).toBe(false))
    await userEvent.click(video)
    await settle()
    await leaveAndReturn()
    await expect(video.paused).toBe(true)

    await video.play()
    await settle()
    video.pause()
    await settle()
    await leaveAndReturn()
    await expect(video.paused).toBe(true)

    await video.play()
    await settle()
    showPage(false)
    video.pause()
    await settle()
    showPage(true)
    await settle()
    await expect(video.paused).toBe(false)

    video.addEventListener('pause', () => setTimeout(() => showPage(false)), { once: true })
    video.pause()
    await settle()
    await expect(video.paused).toBe(true)
    showPage(true)
    await settle()
    await expect(video.paused).toBe(false)
  },
}

/** A pause in the picture-in-picture window is the visitor's, page hidden or not. */
export const AutoplayPausedInItsOwnWindow: Story = {
  args: { autoplay: true },
  beforeEach: () => () => {
    restorePage()
    Reflect.deleteProperty(document, 'pictureInPictureElement')
  },
  play: async ({ canvasElement }) => {
    const video = videoIn(canvasElement)
    await waitFor(() => expect(video.paused).toBe(false))
    Object.defineProperty(document, 'pictureInPictureElement', { configurable: true, value: video })
    showPage(false)
    video.pause()
    await settle()
    showPage(true)
    await settle()
    await expect(video.paused).toBe(true)
    await expect(video.controls).toBe(true)
  },
}

/** A clip that breaks while it plays shows the controls. */
export const AutoplayThatBreaks: Story = {
  args: { autoplay: true },
  play: async ({ canvasElement }) => {
    const video = videoIn(canvasElement)
    await waitFor(() => expect(video.paused).toBe(false))
    video.dispatchEvent(new Event('error'))
    await waitFor(() => expect(video.controls).toBe(true))
  },
}

/** A browser that will not resume the clip is asked once, and the controls come up. */
export const AutoplayThatCannotResume: Story = {
  args: { autoplay: true },
  beforeEach: () => restorePage,
  play: async ({ canvasElement }) => {
    const video = videoIn(canvasElement)
    await waitFor(() => expect(video.paused).toBe(false))
    const play = spyOn(video, 'play').mockRejectedValue(new DOMException('', 'NotAllowedError'))
    video.pause()
    await settle()
    await expect(play).toHaveBeenCalledTimes(1)
    await expect(video.paused).toBe(true)
    await expect(video.controls).toBe(true)
    play.mockRestore()
    await video.play()
    await settle()
    await expect(video.paused).toBe(false)
    await expect(video.controls).toBe(true)
  },
}

/** The site's Reduce motion control, as a clock a story can turn. */
let reduced = false
const listeners = new Set<() => void>()
const clock: OrbitalMotionClock = {
  getSnapshot: () => reduced,
  now: (timestamp) => timestamp,
  subscribe: (listener) => {
    listeners.add(listener)
    return () => listeners.delete(listener)
  },
}
const reduceMotion = (next: boolean) => {
  reduced = next
  for (const listener of listeners) listener()
}

/**
 * Under Reduce motion the clip holds still until the visitor plays it, and
 * turning the setting on stops one that is already playing.
 */
export const AutoplayUnderReduceMotion: Story = {
  args: { autoplay: true },
  beforeEach: () => {
    reduced = true
    return () => {
      reduced = false
    }
  },
  decorators: [
    (Story) => (
      <OrbitalMotionContext.Provider value={clock}>
        <Story />
      </OrbitalMotionContext.Provider>
    ),
  ],
  play: async ({ canvasElement }) => {
    const video = videoIn(canvasElement)
    await waitFor(() => expect(video.getAttribute('src')).toBe(CLIP))
    await expect(video.paused).toBe(true)
    await expect(video.controls).toBe(true)
    await video.play()
    await waitFor(() => expect(video.paused).toBe(false))
    reduceMotion(false)
    await waitFor(() => expect(video.paused).toBe(false))
    reduceMotion(true)
    await waitFor(() => expect(video.paused).toBe(true))
  },
}
