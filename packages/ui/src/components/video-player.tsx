'use client'

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react'

import { cn } from '../lib/utils'
import { useOrbitalMotion } from './motion-clock'

const REDUCED_MOTION = '(prefers-reduced-motion: reduce)'
/** How soon before the page hides a pause still counts as part of it, in ms. */
const LEAVING = 300
const noSubscription = () => () => {}
const no = () => false

/** The visitor's device setting, or the site's own "Reduce motion" control. */
function useReducedMotion() {
  const clock = useOrbitalMotion()
  const paused = useSyncExternalStore(
    clock?.subscribe ?? noSubscription,
    clock?.getSnapshot ?? no,
    no,
  )
  const device = useSyncExternalStore(
    (notify) => {
      const list = window.matchMedia(REDUCED_MOTION)
      list.addEventListener('change', notify)
      return () => list.removeEventListener('change', notify)
    },
    () => window.matchMedia(REDUCED_MOTION).matches,
    no,
  )
  return paused || device
}

export type VideoPlayerProps = {
  src: string
  /** Names the video for assistive technology. */
  title: string
  /** The address of the still shown before it plays. */
  poster?: string
  /** The address of a WebVTT file. Its host has to allow this origin (CORS). */
  closedCaptions?: string
  /** Starts by itself, muted, looping and without controls, while it is on screen. */
  autoplay?: boolean
  className?: string
}

/**
 * A video file in the browser's own player, whole in a 16:9 frame: a portrait
 * clip is letterboxed, never cropped.
 *
 * With `autoplay` it is fetched when it first comes near the screen and stopped
 * while it is out of view, and it runs without controls. A click on it, or the
 * button that keyboard focus reveals, holds it still (WCAG 2.2.2). What the
 * visitor chooses is kept, and the controls stay once they have chosen.
 *
 * A pause that comes as the page is hidden is the browser's, and the clip
 * resumes when the page is back. So is the first pause on a visible page while
 * there are no controls, and the clip is started again at once. A second one is
 * kept, because it may be the visitor using the browser's own menu. A clip that
 * cannot run shows the controls, as one held by the visitor or by reduced
 * motion does, so there is always a way to play it.
 */
export function VideoPlayer({
  src,
  title,
  poster,
  closedCaptions,
  autoplay = false,
  className,
}: VideoPlayerProps) {
  const video = useRef<HTMLVideoElement>(null)
  const [near, setNear] = useState(false)
  const [inView, setInView] = useState(false)
  const reduced = useReducedMotion()
  // The visitor's own answer. It lapses when the motion setting changes, so
  // turning "Reduce motion" on stops a clip they had started.
  const [choice, setChoice] = useState<boolean | null>(null)
  const [choiceUnder, setChoiceUnder] = useState(reduced)
  if (choiceUnder !== reduced) {
    setChoiceUnder(reduced)
    setChoice(null)
  }
  // It will not run: data saver, low power, or a file that does not play.
  const [refused, setRefused] = useState(false)
  const wanted = choice ?? !reduced
  const running = autoplay && inView && wanted
  const held = !wanted || refused
  const controls = !autoplay || held || choice !== null
  // The play event on its way is the component's, not the visitor's.
  const starting = useRef(false)
  // The one retry is spent. The clip or the page coming back into view renews it.
  const retried = useRef(false)
  // The last pause taken as the visitor's: when, by the event's clock, and the
  // choice it replaced.
  const lastPause = useRef<{ at: number; was: boolean | null }>({ at: -Infinity, was: null })

  const start = useCallback(() => {
    const element = video.current
    if (!element?.paused || document.visibilityState === 'hidden') return
    starting.current = true
    element.play().catch((error: unknown) => {
      // A pause that overtakes the start aborts it, which is not a refusal.
      if (error instanceof DOMException && error.name === 'AbortError') return
      starting.current = false
      setRefused(true)
    })
  }, [])

  useEffect(() => {
    const element = video.current
    if (!element || !autoplay) return
    // Hydration leaves `muted` unset on a server-rendered element, and a
    // browser refuses to start a clip with sound.
    element.muted = true
    const watch = (onChange: (seen: boolean) => void, rootMargin?: string) => {
      const observer = new IntersectionObserver(
        (entries) => onChange(entries.at(-1)?.isIntersecting ?? false),
        { rootMargin },
      )
      observer.observe(element)
      return observer
    }
    const observers = [watch((seen) => seen && setNear(true), '200px 0px'), watch(setInView)]
    // A browser may pause the clip just before it reports the page hidden.
    const onHide = () => {
      if (document.visibilityState !== 'hidden') return
      const { at, was } = lastPause.current
      if (performance.now() - at < LEAVING) setChoice(was)
    }
    document.addEventListener('visibilitychange', onHide)
    return () => {
      observers.forEach((observer) => observer.disconnect())
      document.removeEventListener('visibilitychange', onHide)
    }
  }, [autoplay])

  useEffect(() => {
    const element = video.current
    if (!element || !autoplay) return
    if (!running) {
      element.pause()
      return
    }
    const resume = () => {
      retried.current = false
      start()
    }
    resume()
    document.addEventListener('visibilitychange', resume)
    // A page restored from the back/forward cache.
    window.addEventListener('pageshow', resume)
    return () => {
      document.removeEventListener('visibilitychange', resume)
      window.removeEventListener('pageshow', resume)
    }
    // A new file loads paused, without a pause event.
  }, [running, autoplay, start, src])

  const player = (
    // eslint-disable-next-line jsx-a11y/media-has-caption -- the captions file is the editor's to add
    <video
      ref={video}
      src={!autoplay || near ? src : undefined}
      aria-label={title}
      controls={controls}
      playsInline
      muted={autoplay}
      loop={autoplay}
      // With a poster there is nothing to fetch until it plays.
      preload={poster ? 'none' : 'metadata'}
      poster={poster}
      // A cross-origin track loads only in CORS mode, which the video shares.
      crossOrigin={closedCaptions ? 'anonymous' : undefined}
      onClick={(event) => {
        if (controls) return
        // The controls this brings back would take the same click as "play".
        event.preventDefault()
        setChoice(false)
      }}
      onPlay={(event) => {
        const own = starting.current
        starting.current = false
        setRefused(false)
        if (autoplay && !own && (!running || refused) && !event.currentTarget.paused)
          setChoice(true)
      }}
      onPause={(event) => {
        const element = event.currentTarget
        if (!running || !element.paused) return
        // Its own window has a pause button, and outlives the page being hidden.
        const floating = document.pictureInPictureElement === element
        if (!floating && document.visibilityState === 'hidden') return
        if (floating || choice || retried.current) {
          if (!floating) lastPause.current = { at: event.timeStamp, was: choice }
          setChoice(false)
        } else {
          retried.current = true
          start()
        }
      }}
      onError={() => setRefused(true)}
      className={cn('rounded-card bg-ink aspect-video w-full', className)}
    >
      {closedCaptions ? (
        <track kind="captions" src={closedCaptions} srcLang="en" label="English" default />
      ) : null}
    </video>
  )
  if (!autoplay) return player
  return (
    <div className="relative">
      {player}
      <button
        type="button"
        aria-label={`${held ? 'Play' : 'Pause'} video: ${title}`}
        onClick={() => {
          if (held) video.current?.play().catch(() => {})
          else setChoice(false)
        }}
        className="bg-ink focus-visible:ring-brand pointer-events-none absolute left-4 top-4 px-4 py-2 text-sm text-white opacity-0 focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2"
      >
        {held ? 'Play' : 'Pause'}
      </button>
    </div>
  )
}
