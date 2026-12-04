# Implementation foundation

This document records the implementation conventions for Phase 1. It is deliberately narrower than
the [project plan](PLAN.md) and the
[SysML v2 model](../model/MandelbrotInteriority.sysml): those documents define intent and
requirements, while this one defines the working boundaries and repeatable commands.

## Supported environment

- Node.js 24.21.0 LTS (`.nvmrc`)
- npm 12.1.0 (recorded in `packageManager`)
- Python 3.14.7 for the offline catalog generator and CI validation
- Current stable desktop Firefox and Chrome/Chromium
- A mainstream four-core laptop with integrated graphics as the performance baseline

The measured Phase 0 target-hardware results, preliminary budgets, renderer
decision, and reproduction commands are recorded in
[the Phase 0 benchmark report](PHASE0_BENCHMARK.md).
[ADR 0002](decisions/0002-phase-0-renderer-zoom-and-gpu-gate.md) closes the
decision with Worker CPU, a `6,000,000×` product ceiling, and explicit WebGPU
and perturbation reconsideration gates.

TypeScript is pinned to 6.0.3. TypeScript 7 is the current npm `latest`, but the current typed ESLint
release supports TypeScript only through 6.0.x. The project should move to TypeScript 7 after that
toolchain compatibility is explicit.

## Local workflow

```sh
npm ci
npm run dev
```

Vite serves the application at `http://127.0.0.1:5173`. The other common commands are:

| Command                          | Purpose                                                  |
| -------------------------------- | -------------------------------------------------------- |
| `npm run format`                 | Format supported source and documentation                |
| `npm run format:check`           | Check formatting without changing files                  |
| `npm run lint`                   | Run ESLint with typed, strict TypeScript rules           |
| `npm run typecheck`              | Check UI, worker, Node, and browser-test projects        |
| `npm run catalog:test`           | Run the Python unit tests of the catalog tools           |
| `npm run catalog:check`          | Independently regenerate and validate catalog data       |
| `npm run catalog:core:inputs`    | Check the core's input hashes and digest (fast)          |
| `npm run catalog:core:verify`    | Regenerate the core and cross-check it (several minutes) |
| `npm run fixtures:check`         | Regenerate high-precision orbit fixtures                 |
| `npm run fixtures:golden:check`  | Check the kernel and colorized golden fixtures           |
| `npm run evidence:release`       | Run the release evidence harness (plan section 9)        |
| `npm run evidence:palette`       | Compute the palette acceptance metrics                   |
| `npm run test:visual:container`  | Compare advisory screenshots in the pinned container     |
| `npm run evidence:cpu`           | Measure the CPU renderer and print environment data      |
| `npm run poc:perf`               | Run the PoC differential harness (directional evidence)  |
| `npm run poc:bench:pr2`          | Run the pr2 allocation microbench (directional evidence) |
| `node tools/measure_ui_path.mjs` | Collect target-device UI-path presentation marks         |
| `npm run test:unit`              | Run deterministic unit and worker tests                  |
| `npm run test:browser`           | Run end-to-end and pilot tests in Chromium and Firefox   |
| `npm run build`                  | Type-check and create production assets in `dist/`       |
| `npm run build:assets`           | Create assets after an already-successful type-check     |
| `npm run preview`                | Serve the production build at `http://127.0.0.1:4173`    |
| `npm run check`                  | Run the fast local pre-PR checks                         |

Install Playwright's managed browsers once on a development machine:

```sh
npx playwright install chromium firefox
```

`npm run test:unit` and `npm run test:browser` contain the deterministic domain, worker, and
interaction checks for the current vertical slice.

## Architecture boundaries

The browser main thread owns DOM interaction, accessibility, viewport intent, and presentation. It
must not run orbit iteration, per-pixel classification, or palette mapping. The rendering worker
owns numerical work, cancellation, progress, semantic frame storage, and raster production. Only
colorized RGBA frames cross back to the UI; the view-independent semantic arrays stay worker-local.
The message protocol between the threads is a domain boundary, not an incidental serialization of
UI state.

The intended dependency direction is:

1. Domain types and pure numerical functions depend on no browser UI.
2. The worker depends on domain and numerical modules.
3. The UI depends on domain contracts and the worker client, but not worker implementation modules.
4. The three current interior views consume the same semantic frame. Changing the view recolors the
   current coarse or stable frame without restarting orbit classification.
5. Catalog identifiers and mathematical evidence remain distinct. A label may be attached only
   when the available evidence supports it, and unresolved points remain explicit.

The Phase 1 semantic frame uses full-raster typed arrays for status, detected period, smooth escape
iteration or multiplier magnitude, and multiplier angle. A bounded, single-entry store retains only
the current stable frame. Its key includes an explicit semantic-algorithm version, canonical
viewport, raster size, and resolved quality limits; it deliberately excludes the selected interior
view. Navigation, resolution, quality, or algorithm changes invalidate the entry. If the view
changes during classification, the worker keeps the same computation and applies the newest view to
subsequent frames.

Selected-point inspection remains a separate computation. The selected coordinate need not be the
center of a sampled raster pixel, and the inspector returns richer evidence than the compact
full-frame representation.

Separate TypeScript configurations enforce different ambient environments for application and worker
code. `tsconfig.app.json` supplies DOM types; `tsconfig.worker.json` supplies Web Worker types. Shared
math and protocol modules should stay free of both environments where practical.

Phase 1 uses the binary64 CPU implementation inside a replaceable module Worker. The UI still owns
exactly one module Worker via `RendererWorkerClient`. `RenderWorkerRuntime` collaborates with the
renderer-neutral `Renderer` contract only (`render`, `inspect`, `colorize`); cache, inspect, view
coalescing, cancel, and `error` recovery stay on that UI-facing boundary. `CpuRenderer.render()`
still does a serial coarse classify, then a stride-1 stable classify. When production
`render.worker.ts` injects a nested `TilePool` with `workerCount > 1`, only the stable classify is
fanned across exclusive row bands in nested `tile.worker` module workers. The `TilePool` interface
lives next to `Renderer` in `src/render/renderer.ts`; nested `Worker` construction stays in
`src/worker/`. Coarse, inspect, and
colorize stay in-process on the supervisor. Tile messages are worker-internal; they never appear on
`MainToWorkerMessage` / `WorkerToMainMessage`. There is no SharedArrayBuffer, no `Atomics`, and no
`Cross-Origin-Embedder-Policy: require-corp` — children transfer band-sized typed arrays back, the
supervisor merges them, and the existing `onFrame(stable)` path colorizes one UI `frame`.

Nested tile workers are constructed only in `render.worker.ts`, lazily on the first tiled stable
classify, and clamped to `min(4, max(1, hardwareConcurrency || 1))`. `workerCount === 1` never
calls the factory. Dedicated workers have no `close` event: `RendererWorkerClient.terminate()` of
the UI-facing supervisor empties the HTML owner-set so nested children die with it. `TilePool.dispose()`
still `terminate()`s children when in-process shutdown can run. Chromium CDP `Target.getTargets`
after first stable and after one `failRenderer` recovery is `1+N` workers (`N` in 1..4), not
`2*(1+N)`.

The UI worker client retains the current render and point-inspection intent, automatically recreates
the Worker once after a consecutive worker, message-decoding, or reported render failure, and then
exposes a nonblocking manual retry instead of entering a restart loop. A future GPU or WebAssembly
implementation must satisfy the same protocol, preserve the CPU path as its automatic fallback, and
must not leak renderer-specific state into the UI.

Selected coordinates use viewport-aware display precision. The number of displayed decimal places
is derived from the vertical units per raster pixel, retains one guard digit so adjacent selectable
samples remain distinguishable, and is capped at 15 decimal places for binary64. This policy avoids
implying fixed sub-raster precision at the full-set view while allowing appropriately finer
coordinates at higher magnification. Catalog source coordinates remain stored independently at
their canonical data precision.

Shareable links follow [ADR 0009](decisions/0009-shareable-url-schema.md). `src/ui/share-state.ts`
is the pure v1 codec and `src/ui/share-link.ts` its application boundary: startup precedence, the
address-bar query, the copied link, and the notice text. The UI reads the address once at mount,
records a settled view with `history.replaceState` 500 ms after a stable frame (never during a
pointer session or while a render is pending), and copies only the v1 fields through the Copy link
control. The benchmark parameters in `src/ui/benchmark-params.ts` stay separate: `perf=1` is
orthogonal to a share link, and `view=<re>,<im>,<spanY>&quality=` applies only to a URL without
share fields.

The catalog follows [ADR 0012](decisions/0012-catalog-navigation-and-marker-density.md) and
[ADR 0014](decisions/0014-generated-catalog-core.md); the data and its checks are described in
[catalog/README.md](../catalog/README.md). The renderer never reads the catalog. The curated layer
(`catalog/components.v2.json`) is bundled with the application, and the generated period 1 to 12
core (`catalog/core.v1.bin`) loads in a worker (`src/worker/catalog-core.worker.ts`, through
`src/ui/catalog-core-client.ts`) after the first stable frame, is verified by SHA-256, and is handed
to the panel and the viewport index asynchronously; if it cannot load, the curated layer stays.
Markers are bounded by `src/ui/marker-density.ts` and the lookup by `src/catalog/viewport-index.ts`;
the list and find field are `src/ui/catalog-panel.ts` and `src/catalog/find.ts`.

The marker policy also sizes what it places. `markerGlyphPx` in `src/ui/marker-density.ts` draws each
glyph at half its component's size on screen, clamped to 10 to 16 CSS px, so a marker points at its
component and never outlines it. Until 2026-12-04 the glyph was the component's own size up to 40 px
and a larger satellite got a ring of its diameter; the owner's review removed both. Hit boxes and
collisions do not depend on the glyph size. Label boxes use the text width that the UI measures in
the label's own font (`labelWidthPx`), with the per-character estimate only as the fallback; this
replaced the fixed 14rem maximum recorded in ADR 0014.

The explorer work that followed the core atlas keeps the same boundaries (recorded 2026-11-25; the
tests are listed in
[REQUIREMENTS.md](verification/REQUIREMENTS.md#explorer-refinements-after-the-core-atlas)):

- **Dynamics portrait** (`src/domain/dynamics-portrait.ts`). An `inspect` request with
  `portrait: true` makes the worker post a `portrait` message after the `inspection`: the filled
  Julia set of the inspected point, its critical orbit and, only when the inspection reported an
  attracting cycle, that cycle refined by Newton. It is display only and never changes a
  classification.
- **Component lens** (`componentLens` in `src/ui/application.ts`). The lens is drawn on the main
  thread from the inspection's |λ| and arg λ alone. Selecting a p/q tick posts `locate-child`; the
  worker continues the multiplier to the root and solves for the child's centre
  (`src/domain/child-component.ts`), then answers `child-component` with the child or a reason for
  refusing. The UI zooms to a located child and names it when the catalog lists it.
- **Nesting trail** (`src/catalog/nesting.ts`, `src/ui/nesting-trail.ts`). Above the canvas, the
  angled internal address of the deepest catalog component around the view's centre, each period a
  button that zooms to that ancestor. It uses catalog data and size estimates on the main thread,
  runs no orbit iteration, and is a navigation guide, not a classification.
- **Period spectrum** (`src/ui/legend-model.ts`, `src/ui/semantic-legend.ts`). The period legend
  lists the emphasized periods by area with bars on a four-decade log scale, and the periods behind
  "Other periods" in a list of their own. It reads the period key that already arrives with each
  frame.

## Testing boundaries

- Verification is layered. Pure domain mathematics uses deterministic inputs
  and declared numerical tolerances; worker tests verify message ordering,
  cancellation, and evidence-budget propagation; browser tests verify
  user-visible invariants rather than incidental pixel-perfect values. For
  example, rectangle fitting is checked numerically in unit tests, while
  Playwright checks that a visible selection meaningfully increases
  magnification, enables reset, reveals the appropriate labels, and starts a
  replacement render.
- Unit tests should cover pure complex arithmetic, viewport transforms, orbit/classification rules,
  catalog matching, cancellation state, and protocol validation.
- Worker tests should verify progressive/coarse-to-stable messages, semantic-frame reuse and
  in-progress view coalescing, and rejection of work superseded by different dynamics.
- Playwright tests should cover the first-use render, requested/coarse/stable presentation order,
  reset, bounded zoom feedback, semantic legend, keyboard operation, arbitrary-point inspector
  evidence, bounded worker recovery, forced colors, and manual retry. Stable `data-render-stage`
  and `data-render-request-id` attributes expose presentation state without asserting transient
  computed transforms. Record immediate pointer-pan feedback and Escape/pointer-cancel rollback in
  the manual release-browser evidence because CI's synthetic pointer path does not expose that
  intermediate state reliably.
- Tests that must act while a computation is in flight use the coarse gate
  (`src/worker/coarse-gate.ts`): in dev and `e2e`-mode builds only, a test message makes each render
  wait after its coarse frame until released or cancelled. The gate wraps the `Renderer` and passes
  every argument through. The production build does not construct it.
- The research pilots (`tests/e2e/numerical-verifier-pilot.spec.ts`,
  `tests/e2e/perturbation-pilots.spec.ts`) run in their own Playwright projects, `pilot-chromium`
  and `pilot-firefox`, against the Vite dev server, because they load `/poc` modules and
  `/fixtures` files that the production build does not serve. The application suite runs against
  the `e2e`-mode preview build. `npm run test:browser` runs all four projects.
- Phone-layout checks should cover 320, 375, and 430 CSS-pixel viewports, assert no horizontal
  document overflow, keep the canvas at its compact aspect ratio, bound the first-use guide to the
  visual viewport, and enforce 44 CSS-pixel primary control targets. The 320 CSS-pixel state check
  also covers selected evidence, long fact values, persistent renderer failure, and manual retry.
- Shareable links: unit tests pin the codec (exact round trip, every malformed field, clamping,
  versions) and the startup precedence over the benchmark parameters; browser tests in both engines
  cover the round trip, copy link, malformed and unknown-version links, and the harness parameters.
  Copy tests stub `navigator.clipboard` with `page.addInitScript`, because Playwright cannot grant
  clipboard permissions in Firefox.
- Catalog and goldens: the catalog tools, the core and its cross-check are covered by
  [catalog/README.md](../catalog/README.md#validation), and the golden fixtures, their update
  procedure and the advisory screenshots by
  [fixtures/README.md](../fixtures/README.md#golden-fixture-policy); this document does not restate
  them.
- Numerical fixtures must state their provenance and tolerances. Independently generated fixtures
  intended for reuse belong under CC0-1.0; application tests remain GPL-3.0-only.
- Performance assertions should use broad budgets and recorded hardware context. Avoid making CI
  timing on shared runners the normative performance measurement. Pair
  `mi:cancellation-requested` and `mi:cancellation-acknowledged` marks by request ID for p95.

## Continuous integration

`.github/workflows/ci.yml` runs four jobs for pull requests, changes to `main`, and on request:

- Lean pilot: builds the pinned Lean project, verifies the pilot theorem axioms, and checks source
  style;
- Static checks and unit tests (`quality`): formatting, lint, type-check, the Python catalog tool
  tests, catalog and core-input checks, orbit and golden fixtures, unit tests, and a production build;
- Browser tests (`browser`): Playwright against current managed Chromium and Firefox binaries;
- Advisory screenshots (`visual`): the screenshot comparison in the pinned Playwright container, with
  `continue-on-error`, so it can never fail the workflow.

A second workflow, `.github/workflows/catalog-core.yml` (`Catalog core`), regenerates and
cross-checks the period 1 to 12 core (several minutes). It runs only when the catalog or its tools
change, on pushes to `main`, and on request.

The jobs use `npm ci` and the checked-in lockfile. Failed browser runs upload their Playwright report;
successful quality runs retain the built `dist/` directory briefly for inspection. Branch protection
should require the `Lean pilot`, `Static checks and unit tests` and `Browser tests` jobs before
merge. It should not require `Advisory screenshots` (advisory by decision) or `Catalog core` (its
path filter means it does not run on every pull request, and a required check that never starts
blocks the merge).

## Cloudflare Pages

Cloudflare Pages can deploy the Vite output without Workers or a Wrangler configuration. Connect the
GitHub repository and use these project settings:

| Setting                | Value                                            |
| ---------------------- | ------------------------------------------------ |
| Production branch      | `main`                                           |
| Build command          | `npm run build`                                  |
| Build output directory | `dist`                                           |
| Root directory         | repository root                                  |
| Node version           | `24.21.0` via `.nvmrc` or `NODE_VERSION=24.21.0` |

Enable preview deployments for pull requests. Do not store secrets in Vite `VITE_*` variables: all
such variables are compiled into client assets. The application is intended to remain a fully static
site, so no runtime secret should be necessary.

`public/_headers` adds conservative browser security headers to the deployed assets. If a later
WebAssembly renderer uses shared memory, add and test
`Cross-Origin-Embedder-Policy: require-corp` alongside the existing opener policy; that change can
affect externally loaded resources and should not be made speculatively.

## Phase 2 performance implementation

The Phase 2 performance work extends these conventions with a frozen
acceptance boundary and a directional evidence harness; the governing contract
is the [performance improvement plan](plans/int-m-performance-plan.html), and
[PERFORMANCE-PLAN.md](PERFORMANCE-PLAN.md) tracks the current status of every
workstream and gate.

- Acceptance is versioned policy: `src/domain/verifier.ts` (revision
  `src-verifier-1.0.0`) is the only code path that writes attracting status.
  Candidate sources — any future catalog, chart, algebra, or Newton path —
  propose only.
- The classifier is the watched-lag triggered scan
  (`src/domain/orbit-triggered.ts`), accepted in
  [ADR 0006](decisions/0006-watched-lag-default-classifier.md) on the
  release-protocol Stage A run. The `legacy-scan`, checkpoint, and differential
  modes and the instrumented counting kernel were removed 2026-10-16
  ([ADR 0007](decisions/0007-remove-reference-kernels.md)); the golden kernel
  fixture is the bit-level reference for kernel changes.
- The period policy (`src/domain/period-policy.ts`, revision
  `period-policy-1.0.0`) separates the systematic search budget from
  opportunistic verified discoveries and stamps evidence-source origin
  metadata; it never alters acceptance.
- `poc/performance/` is a self-contained directional harness (Node/V8,
  double-double oracle) and `poc/performance/browser/` a directional browser
  companion; their results are committed, labeled directional, and are not
  release evidence. Normative runs land under `evidence/phase-2/` per the
  [phase-2 evidence contract](../evidence/phase-2/README.md).
- Render observability is part of the worker protocol: every frame carries
  a provenance (`computed` with its `computeId`, or `inflight-replay`,
  `semantic-cache`, `recolor` with the `originComputeId` it reuses), and
  cancellation is acknowledged (`cancel-ack`) separately from quiescence
  (`cancelled`, after every nested tile worker has stopped). The UI maps
  frames to the bounded trace ring through one adapter (`frameDelivery`).
- Legend isolation ([`MI-UX-018`](verification/REQUIREMENTS.md#phase-2-ux-requirements))
  recolors the current frame and never reclassifies: its frame is a `recolor`,
  or an `inflight-replay` during a computation. It is outside the semantic
  cache key and is not in the URL. Since 2026-10-29 hover and focus send
  `outlinedPeriod` (an outline preview that dims nothing) and only a press
  sends `isolatedPeriod` (`src/ui/period-isolation.ts`); both are palette
  inputs handled the same way.
- Browser evidence comes from one release harness, `tools/benchmark/run-release.ts`
  (`npm run evidence:release`); `--release` runs the plan §9 protocol (branded
  stable browsers, headed, ≥22 repetitions, BCa intervals). `--compare` adds
  paired arms, and `--resume` continues an interrupted run. Headed runs need
  an unlocked session; wrap long runs in a screensaver inhibitor.

## Requirements traceability

This foundation directly supports:

| Requirement or decision     | Foundation support                                                                                                                                                                          |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| MI-UX-001 through MI-UX-006 | Vite entry point, first-use browser-test boundary, and production build                                                                                                                     |
| MI-UX-007 through MI-UX-009 | Main-thread/worker separation, point/area navigation, and interaction tests                                                                                                                 |
| MI-UX-010 through MI-UX-012 | Semantic boundary, adaptive labels, definitions, and evidence tests                                                                                                                         |
| MI-UX-013                   | Explicit worker progress, error, and cancellation responsibility                                                                                                                            |
| MI-UX-014                   | OBE WebGPU-first fallback requirement retained for identifier continuity                                                                                                                    |
| MI-UX-015 and MI-UX-016     | Firefox/Chromium coverage plus keyboard/accessibility test boundary                                                                                                                         |
| MI-UX-017                   | Replaceable Worker lifecycle, bounded recovery, manual retry, and future CPU fallback                                                                                                       |
| MI-UX-018                   | Period emphasis key ranked per frame, palette-derived legend, and legend outline and isolation recolored outside the cache key                                                              |
| MI-UX-019                   | Versioned share-link codec, settled-view `replaceState`, copy link, and visible notices                                                                                                     |
| MI-UX-020                   | Catalog panel, find field and bounded markers over the curated layer and the worker-loaded generated core; the core's SHA-256 check and fallback to the curated layer                       |
| MI-UX-021                   | Palette floors set from the simulated minima of the Phase 1 palette (which passed the Phase 1 colour-vision sign-off), checked by Node unit tests; legend colors from the colorizer palette |
| Phase 1 deployment          | Reproducible Vite build and documented Cloudflare Pages settings                                                                                                                            |
| Phase 1 quality             | Strict TypeScript, ESLint, Prettier, Vitest, Playwright, and required CI                                                                                                                    |
