# Ops

Standing rules about the Sanity project's shape, and the commands that do the
routine jobs. Read the rules before touching anything in sanity.io/manage or
running a `datasets` CLI command.

## Datasets: never create, never delete

**An agent does not create or delete datasets.** Not to make room, not to run a
clean experiment, not to tidy up. Ask, and let a human do it.

The rule exists because deleting one is unrecoverable here: restoring from a
backup is an Enterprise feature and requires backups to have been enabled
_before_ the deletion, which they are not on this project. There is no undo
beyond contacting Sanity Support. The rebuild path (below) restores
pipeline-owned content, but anything hand-authored straight into a dataset —
Studio experiments, manual test documents — is gone with it.

This was learned the hard way on 2026-08-15 (#144): `development` was deleted
to fit a dataset cap it was never over, on an assumption nobody checked.

### The project's datasets, and what counts

| Dataset               | Visibility                             | Counts toward the plan limit? |
| --------------------- | -------------------------------------- | ----------------------------- |
| `production`          | public                                 | yes                           |
| `development`         | private (public once the trial lapses) | yes                           |
| `production-comments` | private                                | **no — it is an add-on**      |

**Add-on datasets are complimentary and do not count toward the plan's dataset
limit** ([Sanity docs](https://www.sanity.io/docs/content-lake/datasets)).
Comments and Tasks each create one automatically, paired to the dataset they
serve. `production-comments` is the Comments add-on: it holds Studio comment
threads, not content, and it is not a dataset anyone should be counting,
switching to, or clearing.

So the countable total here is **two**, which is the Free-tier cap — not three.

Two more facts worth holding:

- **Private reverts to public when a trial ends.** `development` is private
  today only because the project is mid-trial. Do not put anything in a Sanity
  dataset that would embarrass you in public.
- **`production` is already public** and always has been. "The dataset is
  private" has never been true of the live one.

## Production holds user content now (2026-08-27)

Editors author in `production`. The build-out rule — committed JSON is the
source of truth and the dataset is disposable (ADR 0003) — now stops at
`development`; in `production`, what an editor wrote outranks what the corpus
says. Four mechanisms hold that line:

```bash
pnpm dataset:backup     # export production → ~/.o3-sanity/backups/ (last three days kept)
pnpm dataset:sync       # that backup, then import into development with --replace
pnpm dataset:drift      # which pipeline-owned documents an editor changed (exit 1 on drift)
```

- **Nothing rebuilds a dataset from the seeds.** A rebuild would delete and
  recreate every unlocked pipeline-owned document and clear any draft
  shadowing one, which means destroying editors' work. A dataset change is a
  targeted migration, or `sync-docs` for named committed documents
  (AGENTS.md → "Changing a dataset").
- **`dataset:sync` never deletes.** `--replace` overwrites a document that
  exists in both datasets with production's copy and leaves
  development-only documents (briefs, experiments) alone. It creates and drops
  no dataset, so the never-create-never-delete rule above is untouched.
- **A nightly backup exists** (`nightly-dataset-backup.yml`): full export of
  `production`, kept as a workflow artifact for three days. It is the only backup
  this plan has — restore is `sanity dataset import <tarball> <dataset>
--replace` from `tools/migration`.
- **A drifted document gets locked, not reloaded.**
  `pnpm --filter @o3/migration drift -- --lock` stamps `migration.locked` on
  every drifted document, and `sync-docs` never replaces a locked document
  from outside it (ADR 0003). To hand one back to the pipeline: port the edit into
  `tools/migration/data/`, then unset the lock.

## Rebuilding a dataset from scratch

**You cannot, and that is deliberate.** No command rebuilds a dataset from the
committed JSON. There is no
scratch dataset left to rebuild into: `development` mirrors `production` via
`pnpm dataset:sync`, and both hold content no committed JSON knows about.
Nor is there a source to rebuild the corpus from: the WordPress import is
frozen, so `data/converted/` and `data/translated/` are edited by hand like the
seeds, and nothing regenerates them.

To get a `development` that matches the live site, sync it. To change documents
in it, write a targeted migration under `tools/migration/src/migrations/`
(AGENTS.md → "Changing a dataset").

```bash
pnpm dataset development                 # point THIS CHECKOUT at development
pnpm dataset:sync                        # production → development
pnpm --filter @o3/migration verify       # read-only: is the dataset healthy?
```

`pnpm dataset` with no argument prints which dataset each entry point is
pointed at. It rewrites three gitignored `.env.local` files at once — web app,
typegen, migration — because the migration commands resolve their dataset
independently of the web app, and the two silently disagreeing is what once
sent every load to production.

**Then look at it in a browser.** A targeted migration that succeeds against
the wrong dataset looks exactly like one that worked.

## Everyday commands

```bash
pnpm frontier                 # READY / BLOCKED / CLAIMED across every open map
pnpm frontier 63              # one map
pnpm wt new <n>               # claim a ticket, branch it, worktree it, install

pnpm dataset:backup           # export production to a local tarball
pnpm dataset:sync             # production → development (backup first, no deletes)
pnpm dataset:drift            # which pipeline-owned documents an editor changed

pnpm dev:web                  # the site
pnpm storybook                # the component library
pnpm down                     # stop what dev started

pnpm check                    # lint + typecheck, affected packages only
pnpm test                     # the full suite (checkpoint, not a loop)
pnpm vr                       # pixel diff against the merge base
pnpm typegen                  # schema.json + generated types, after a schema edit

pnpm schema:deploy            # deploy the schema so get_schema sees it
pnpm schema:check             # fails if the deployed schema drifted (a CI gate — see below)
pnpm figma:sync               # what changed in the design file since last sync
pnpm skill:lint               # validate the o3sanity plugin's five skill files
pnpm env:pull                 # restore apps/web/.env.local from Vercel
```

## Deployments: two Vercel projects, one repo

The site and Storybook deploy from this repository, each from its own Vercel
project on the `o3-world` team.

| Project               | Root directory | Branch that is production | What triggers a build                            | What gates it                                                        |
| --------------------- | -------------- | ------------------------- | ------------------------------------------------ | -------------------------------------------------------------------- |
| `o3-sanity-web`       | `apps/web`     | `main`                    | `deploy.yml` / `promote.yml` — no Git connection | the `affected` job: `turbo run build --filter=@o3/web... --affected` |
| `o3-sanity-storybook` | repo root      | `main`                    | `deploy-storybook.yml`                           | —                                                                    |

### Which branch reads which dataset

| Trigger                 | Dataset       | Where it lands                     |
| ----------------------- | ------------- | ---------------------------------- |
| PR into `develop`       | `development` | a preview URL                      |
| push to `develop`       | `development` | `o3-sanity-web-develop.vercel.app` |
| PR into `main`          | `production`  | a preview URL                      |
| push to `main`          | `production`  | `o3-sanity-web-staging.vercel.app` |
| `promote.yml` (by hand) | `production`  | o3world.com                        |

`deploy.yml` sets `NEXT_PUBLIC_SANITY_DATASET` from the target branch, and the build inlines it. A
push also deploys the schema to that same dataset, so a new field reaches `development` editors when
it merges and `production` editors when it is released.

**Content added on develop does not travel with the code.** It lives in `development`, and the next
`pnpm dataset:sync` writes production's copy over any document the two share. The publish webhook
also calls only the production site, so a page on the develop URL shows newly published content
after the next deploy.

The repo-root `vercel.json` turns Git deployments off. It is the configuration
file for whatever is rooted at the repo root — the Storybook project — and not
for `o3-sanity-web`, because Vercel reads a project's `vercel.json` from its
root directory.

The `xo-sanity-web` Vercel project and O3XO's Sanity project (`tunpgire`) still
exist outside the repo, pending manual removal (#490). Nothing here deploys to
either.

## The revalidate webhook carries its own list of types

Published visitors get freshness from one Sanity webhook — `next-revalidate` on
`naorcr6k`, POSTing `{_type, "slug": slug.current}` to `/api/revalidate` on the
production site. Its GROQ **filter names the document types by hand**:

```
_type in ["page","insight","caseStudy","collectionIndex","siteSettings",
          "person","client","category","industry","serviceOffer"]
```

A routed type missing from that list publishes to silence. The route handler is
not the gap — it derives `sanity:<type>` from whatever payload arrives and
flushes the routed types wholesale — so a type the filter drops never reaches
it, and the page serves its prerender until something else publishes or the
project redeploys. `collectionIndex` sat outside the list from #347 until
2026-08-28, which is how a reordered `/work` feed stayed on the old order with
nothing failing anywhere.

Nothing checks this list against the schema (#374). When you add a document
type that a route renders, add it here:

```bash
pnpm --filter @o3/sanity exec sanity hook list          # what is configured
```

`brief` is deliberately absent — authoring material, rendered by no route.

## `schema:check` is a gate, not a chore

Production keeps itself honest. Every push to main deploys the schema and then
runs `pnpm schema:check` against `production`, and the deploy job fails if the
two disagree — a `schema:deploy` can exit 0 without landing, or land against
the wrong workspace. `promote.yml` asserts the same thing for the SHA it
promotes, because that SHA is hand-picked and may be older than main.

What a deploy publishes is the Studio's one workspace, `default`, so a
schema-driven writer — `get_schema`, the typeset skill — is offered exactly
the blocks the app renders. The check fails on any schema document in the
dataset that the deploy did not write, so a deploy from an old checkout cannot
sit beside the current one quietly. A
scheduled run at 05:00 UTC (`nightly-schema-drift.yml`) catches what neither
sees: a hand-run deploy pointed at the wrong dataset, a Studio-side edit, a
push whose deploy job was cancelled. It files one tracking issue against map
#63, re-comments on it each night the drift lasts, and closes it on the first
clean run.

So typing `pnpm schema:check` at a production checkout proves only what the
last deploy job already proved. A push to `develop` deploys and checks
`development` the same way, so the schema there is the last merged one, not your
branch's.

No PR is gated on the state of a dataset. A branch that edits a schema is meant
to be ahead of the deployed one until it merges.

## When a build fails on a missing dataset

```
Error: Sanity dataset "development" cannot be read without SANITY_API_READ_TOKEN.
```

The checkout is pointed at a dataset it cannot read — usually one that no
longer exists, or a private one with no token. Either `pnpm dataset production`
to use the public dataset, or `pnpm env:pull` for a token. Do not "fix" it by
creating a dataset.
