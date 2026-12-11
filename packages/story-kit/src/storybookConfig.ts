import { createRequire } from 'node:module'
import fs from 'node:fs'
import path from 'node:path'

import type { StorybookConfig } from '@storybook/nextjs-vite'
import type { InlineConfig } from 'vite'
import tsconfigPaths from 'vite-tsconfig-paths'

import { REPO_ROOT_PREFIX, SHARED_STORY_ROOTS, STORY_GLOB_SUFFIX } from './storyRoots'

export interface StorybookHostOptions {
  /** Absolute path of the host's own `.storybook` directory. */
  configDir: string
  /**
   * Repo-relative story roots this host globs on top of the shared packages —
   * the app it serves.
   */
  appStoryRoots?: readonly string[]
  /**
   * A captured-prototypes directory (ADR 0010), relative to `configDir`. The
   * host that has one globs it for stories and mounts the sets inside it.
   */
  prototypesDir?: string
}

/**
 * The `.storybook/main.ts` of every Storybook host in this repo.
 *
 * A host is a thin shell: it names its story roots, its prototypes if it has
 * any, and nothing else. Everything a Storybook host here needs to survive —
 * the React pinning below, the prototype mounts, the `'use client'` warning
 * floor — lives here, so the host config stays a thin shell.
 */
export function defineStorybookConfig({
  configDir,
  appStoryRoots = [],
  prototypesDir,
}: StorybookHostOptions): StorybookConfig {
  const roots = [...SHARED_STORY_ROOTS, ...appStoryRoots]
  const stories = roots.map((root) => `${REPO_ROOT_PREFIX}/${root}/${STORY_GLOB_SUFFIX}`)
  if (prototypesDir) stories.push(`${prototypesDir}/${STORY_GLOB_SUFFIX}`)

  return {
    stories,
    staticDirs: prototypeMounts(configDir, prototypesDir),
    addons: [
      '@storybook/addon-docs',
      '@storybook/addon-a11y',
      // Renders a "Design" tab beside a story when it sets
      // `parameters.design = { type: 'figma', url }` — the source-of-truth
      // frame next to the built component.
      '@storybook/addon-designs',
    ],
    framework: {
      name: '@storybook/nextjs-vite',
      options: {},
    },
    typescript: {
      reactDocgen: 'react-docgen',
    },
    viteFinal: async (cfg: InlineConfig) => viteFinal(cfg, configDir),
  }
}

/**
 * Captured prototypes (`apps/storybook/prototypes/README.md`). A set is a
 * directory with an `index.html` entry page; everything beside it — sibling
 * pages, assets, the artifact's own runtime JS — ships with it, so the
 * cross-links inside a set keep working. Deriving the mounts from disk means
 * adding a prototype is "drop the folder, write a story", with no config edit
 * to forget.
 */
function prototypeMounts(configDir: string, prototypesDir: string | undefined) {
  if (!prototypesDir) return []
  const absolute = path.resolve(configDir, prototypesDir)
  if (!fs.existsSync(absolute)) return []

  return fs
    .readdirSync(absolute, { withFileTypes: true })
    .filter(
      (entry) =>
        entry.isDirectory() && fs.existsSync(path.join(absolute, entry.name, 'index.html')),
    )
    .map((entry) => ({
      from: `${prototypesDir}/${entry.name}`,
      to: `/prototypes/${entry.name}`,
    }))
}

function viteFinal(cfg: InlineConfig, configDir: string): InlineConfig {
  // `@storybook/nextjs-vite` aliases bare `react` (and several subpaths) to
  // next's bundled copy. That's fine for stories whose entire tree lives
  // inside the addon, but stories that pull in workspace components
  // (packages/ui, apps/web) re-import React directly. Two React copies →
  // two `AppRouterContext` instances → the addon's RouterDecorator populates
  // one while `useRouter` reads the other → "expected app router to be
  // mounted" / "more than one copy of React in the same app" crashes. Pin
  // every React entry to the copy the HOST resolves, so there's exactly one
  // instance across the bundle.
  const require_ = createRequire(path.join(configDir, 'main.ts'))
  const reactEntries = {
    react: require_.resolve('react'),
    'react-dom': require_.resolve('react-dom'),
    'react-dom/client': require_.resolve('react-dom/client'),
    'react/jsx-runtime': require_.resolve('react/jsx-runtime'),
    'react/jsx-dev-runtime': require_.resolve('react/jsx-dev-runtime'),
    'react/compiler-runtime': require_.resolve('react/compiler-runtime'),
  }

  // Don't let Vite wipe the terminal — otherwise an on-demand transform or
  // dep-optimize crash (the kind that fires when you navigate to a story
  // whose import graph hits a module Vite can't resolve) scrolls away
  // before you can read it.
  cfg.clearScreen = false
  cfg.logLevel = 'info'
  cfg.resolve = cfg.resolve ?? {}
  // Replace the addon's alias set: pin every React entry to the host's copy
  // (see reactEntries above). Anchored regexes = exact match for the bare
  // import paths only.
  cfg.resolve.alias = Object.entries(reactEntries).map(([name, replacement]) => ({
    find: new RegExp(`^${name.replace(/\//g, '\\/')}$`),
    replacement,
  }))
  cfg.resolve.dedupe = Array.from(
    new Set([...(cfg.resolve.dedupe ?? []), ...Object.keys(reactEntries)]),
  )
  // Per-package `@/*`-style aliases resolve via each file's nearest
  // tsconfig.json `paths`.
  cfg.plugins = [
    ...(cfg.plugins ?? []),
    tsconfigPaths(),
    {
      // The Next plugin adds test aliases after viteFinal. Keep that later
      // layer and next/image's explicit compiled import on the host React too.
      name: 'o3-test-react-identity',
      enforce: 'post',
      config() {
        if (process.env.VITEST !== 'true') return
        return {
          test: {
            alias: {
              ...reactEntries,
              // Directories, as the plugin declares them: the key also matches subpaths.
              'next/dist/compiled/react': path.dirname(reactEntries.react),
              'next/dist/compiled/react-dom': path.dirname(reactEntries['react-dom']),
            },
          },
          resolve: {
            alias: [{ find: /^next\/dist\/compiled\/react$/, replacement: reactEntries.react }],
          },
        }
      },
    },
  ]

  // ── The same pin, for the dependency PRE-BUNDLE ────────────────────────
  //
  // `cfg.resolve.alias` governs the module graph. It does not govern
  // `optimizeDeps`, which runs esbuild with its own resolver — and there the
  // Next preset's `react` → `next/dist/compiled/react/index.js` alias wins
  // and esbuild appends the subpath to it. A dependency whose first line is
  // `import { c } from "react/compiler-runtime"` (the React Compiler's
  // output; `@portabletext/react` and `@sanity/visual-editing` both ship it)
  // therefore asks for
  // `…/compiled/react/index.js/compiler-runtime` — a path that treats a file
  // as a directory — and the optimizer dies before a single story renders.
  //
  // Same fix as above, applied one layer down: resolve every React entry to
  // the host's copy. Excluding each offending package from pre-bundling
  // also works and was tried first; it is whack-a-mole, because the failing
  // import is the compiler's standard preamble and any dependency can grow
  // one on a minor bump.
  //
  // This is the wall `apps/web` has been coding around: `ButtonLink` and
  // `InquiryForm` both carry a "never the next-sanity barrel, it drags in
  // @portabletext/react" comment with a lint rule behind it. Those stay
  // worth keeping (the barrel drags in far more than this), but the reason
  // is now "the barrel is heavy" rather than "Storybook cannot load portable
  // text" — which is what lets a page mockup render a `richText` block, and
  // a page mockup render at all.
  cfg.optimizeDeps = cfg.optimizeDeps ?? {}
  cfg.optimizeDeps.esbuildOptions = {
    ...(cfg.optimizeDeps.esbuildOptions ?? {}),
    plugins: [
      ...(cfg.optimizeDeps.esbuildOptions?.plugins ?? []),
      {
        name: 'o3-pin-react-compiler-runtime',
        setup(build) {
          // ONLY `react/compiler-runtime`, deliberately. Pinning the whole
          // `reactEntries` set here also builds, and then every story fails
          // at runtime with "Cannot read properties of null (reading
          // 'useContext')" from the addon's `virtual:next/image` — because
          // the pre-bundle would then carry the workspace React while the
          // addon's own virtual modules still carry next's compiled copy,
          // which is the two-copies bug at the top of this file, inverted.
          // `compiler-runtime` is the one entry with no counterpart in
          // next's compiled bundle, so it is the one that has to be pinned
          // and the only one that may be.
          build.onResolve({ filter: /^react\/compiler-runtime$/ }, () => ({
            path: reactEntries['react/compiler-runtime'],
          }))
        },
      },
    ],
  }

  // The workspace has `'use client'` components (packages/ui client
  // primitives, apps/web chrome). Vite strips the directive when bundling
  // for Storybook (non-Next) and emits a MODULE_LEVEL_DIRECTIVE warning per
  // module, plus a follow-on SOURCEMAP_ERROR ("Can't resolve original
  // location of error") because stripping the line shifts the source map.
  // The flood is harmless but intermittently tips `storybook build` to a
  // non-zero exit. Drop source maps for the Storybook bundle (it's a static
  // doc build, not debugged) and silence just those two warning codes so the
  // build is deterministic — every other warning still surfaces.
  cfg.build = { ...(cfg.build ?? {}), sourcemap: false }
  cfg.build.rollupOptions = cfg.build.rollupOptions ?? {}
  const prevOnwarn = cfg.build.rollupOptions.onwarn
  cfg.build.rollupOptions.onwarn = (warning, defaultHandler) => {
    if (warning.code === 'MODULE_LEVEL_DIRECTIVE' || warning.code === 'SOURCEMAP_ERROR') return
    if (typeof prevOnwarn === 'function') prevOnwarn(warning, defaultHandler)
    else defaultHandler(warning)
  }

  return cfg
}
