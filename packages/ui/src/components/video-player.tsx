'use client'

import { useEffect, useRef, useState, useSyncExternalStore } from 'react'

import { cn } from '../lib/utils'
import { useOrbitalMotion } from './motion-clock'

const REDUCED_MOTION = '(prefers-reduced-motion: reduce)'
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
 * button that keyboard focus reveals, holds it still (WCAG 2.2.2). A clip that
 * is held, by the visitor, reduced motion or the browser, shows the controls,
 * so there is always a way to play it. They stay once the visitor has used
 * them, and what the visitor chooses is kept.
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
  // It would not start: data saver, low power, or a file that does not play.
  const [refused, setRefused] = useState(false)
  const wanted = choice ?? !reduced
  const running = autoplay && inView && wanted
  const held = !wanted || refused
  const controls = !autoplay || held || choice !== null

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
    return () => observers.forEach((observer) => observer.disconnect())
  }, [autoplay])

  useEffect(() => {
    const element = video.current
    if (!element || !autoplay) return
    // A pause that overtakes the start aborts it, which is not a refusal.
    if (running) {
      element.play().catch((error: unknown) => {
        if (!(error instanceof DOMException && error.name === 'AbortError')) setRefused(true)
      })
    } else element.pause()
  }, [running, autoplay])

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
      // Play and pause that did not come from `running` are the visitor's.
      onClick={(event) => {
        if (controls) return
        // The controls this brings back would take the same click as "play".
        event.preventDefault()
        setChoice(false)
      }}
      onPlay={(event) => {
        setRefused(false)
        if (autoplay && (!running || refused) && !event.currentTarget.paused) setChoice(true)
      }}
      onPause={(event) => {
        if (running && event.currentTarget.paused) setChoice(false)
      }}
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
