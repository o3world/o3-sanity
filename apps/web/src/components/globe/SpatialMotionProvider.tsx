'use client'

import {
  createContext,
  Suspense,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react'
import type { ReactNode } from 'react'
import { useSearchParams } from 'next/navigation'
import { Button, OrbitalMotionContext } from '@o3/ui'
import { createSpatialMotion, type SpatialMotion, type SpatialMotionRoot } from './spatial-motion'
import './motion-control.css'

type MotionContext = {
  motion: SpatialMotion
  blocked: boolean | null
}
const SpatialMotionContext = createContext<MotionContext | null>(null)

/**
 * One clock per document. Each route group's layout mounts its own provider,
 * so client navigation between (site) and (landing) replaces the provider;
 * sharing the clock keeps the visitor's choice and the globe's pose across
 * that swap. The server gets a fresh clock per render, never this one.
 */
let documentMotion: SpatialMotion | null = null
/** Providers currently publishing the clock; the last one out clears the root. */
let publishingProviders = 0
function motionForDocument(): SpatialMotion {
  if (typeof window === 'undefined') return createSpatialMotion()
  return (documentMotion ??= createSpatialMotion())
}
const unpaused = () => false
const noSubscription = () => () => {}

export function useSpatialMotion() {
  return useContext(SpatialMotionContext)?.motion
}

export function SpatialMotionControl() {
  const context = useContext(SpatialMotionContext)
  const paused = useSyncExternalStore(
    context?.motion.subscribe ?? noSubscription,
    context?.motion.getSnapshot ?? unpaused,
    unpaused,
  )
  if (!context) return null
  const reduced = paused || context.blocked === true
  return (
    <Button
      type="button"
      variant="ghost"
      className="spatial-motion-setting cursor-pointer"
      aria-pressed={reduced}
      disabled={context.blocked !== false}
      onClick={() => context.motion.setPaused(!context.motion.getSnapshot())}
    >
      Reduce motion
      <span aria-hidden="true">{reduced ? 'On' : 'Off'}</span>
    </Button>
  )
}

function MotionQuerySync({ refresh }: { refresh: () => void }) {
  const still = useSearchParams()?.has('spatial-still') ?? false
  useEffect(refresh, [still, refresh])
  return null
}

export function SpatialMotionProvider({ children }: { children: ReactNode }) {
  const [motion] = useState(motionForDocument)
  const [blocked, setBlocked] = useState<boolean | null>(null)
  const refreshPreferences = useRef<(() => void) | null>(null)
  const refresh = useCallback(() => refreshPreferences.current?.(), [])
  const context = useMemo(() => ({ motion, blocked }), [motion, blocked])

  useLayoutEffect(() => {
    // Publish only after hydration; the server-owned attributes stay untouched before it.
    const root = document.documentElement as SpatialMotionRoot
    root.__o3SpatialMotion = motion
    const publish = () => {
      if (motion.getSnapshot()) root.dataset.spatialPaused = 'true'
      else delete root.dataset.spatialPaused
    }
    publish()
    const unsubscribe = motion.subscribe(publish)
    publishingProviders++
    return () => {
      unsubscribe()
      publishingProviders--
      if (publishingProviders > 0 || root.__o3SpatialMotion !== motion) return
      delete root.__o3SpatialMotion
      delete root.dataset.spatialPaused
    }
  }, [motion])

  useEffect(() => {
    const reduced = matchMedia('(prefers-reduced-motion: reduce)')
    const update = () => {
      const still = new URLSearchParams(location.search).has('spatial-still')
      const root = document.documentElement
      if (root.hasAttribute('data-spatial-still') !== still)
        root.toggleAttribute('data-spatial-still', still)
      const nextBlocked = reduced.matches || still
      motion.setBlocked(nextBlocked)
      setBlocked(nextBlocked)
    }
    refreshPreferences.current = update
    update()
    reduced.addEventListener('change', update)
    window.addEventListener('popstate', update)
    return () => {
      refreshPreferences.current = null
      reduced.removeEventListener('change', update)
      window.removeEventListener('popstate', update)
      // Layout cleanups run first, so the count already excludes this provider.
      if (publishingProviders === 0) document.documentElement.removeAttribute('data-spatial-still')
    }
  }, [motion])

  return (
    <SpatialMotionContext.Provider value={context}>
      <OrbitalMotionContext.Provider value={motion}>{children}</OrbitalMotionContext.Provider>
      <Suspense fallback={null}>
        <MotionQuerySync refresh={refresh} />
      </Suspense>
    </SpatialMotionContext.Provider>
  )
}
