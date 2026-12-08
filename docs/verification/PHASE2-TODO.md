# Phase 2 TODO

This checklist turns the rest of [Phase 2 — core atlas](../PLAN.md#phase-2--core-atlas)
into an ordered implementation and evidence backlog. The performance part of
Phase 2 (PLAN item "optimize the selected renderer from measured profiles") is
recorded separately in [PHASE-2-CLOSEOUT.md](PHASE-2-CLOSEOUT.md). The other
Phase 2 items had no closeout. The audit behind this list (2026-10-16) found
each one partial or not started.

**Status (2026-12-04): Phase 2 is closed.** The owner closed the phase on
`main` at `6af87a1`
([closeout disposition](PHASE-2-CLOSEOUT.md#phase-2-closeout-disposition)).
Items 1 to 8 are done and performance was approved on 2026-11-29. Two things
are carried past the close and block nothing: the owner's review of the
advisory container screenshot baselines, which is not recorded, and the
pre-release overhead rerun (item 0), which stays a standing step and is not
due. The status notes below are the history.

**Status (2026-10-21):** items 1 to 8 are done, and the flake watch closed as
load noise. Open: the headed Chrome re-measure of the default view ("Easy
default view in Chrome", item 0), the pre-release overhead rerun (item 0, due
only after a kernel change or a browser engine upgrade; last pass on `f97dd6a`),
and the owner's approval of "Phase 2 performance closed"
([closeout](PHASE-2-CLOSEOUT.md#approval)).

**Status (2026-11-29):** the headed Chrome re-measure ran on `eb231de` and
every budget passes in both browsers; the Chrome default view measures
195.6 ms against 250 ms
([closeout](PHASE-2-CLOSEOUT.md#confirming-release-session-2026-11-29)). Open:
the owner's approval of "Phase 2 performance closed"
([closeout](PHASE-2-CLOSEOUT.md#approval)), and the pre-release overhead rerun
(item 0), which is still not due. The smaller owner items listed under
2026-11-25 are unchanged.

**Status (2026-11-29, later):** the owner approved "Phase 2 performance
closed" ([closeout](PHASE-2-CLOSEOUT.md#approval)) and marked
`MI-UX-018`, `MI-UX-019` and `MI-UX-020` Pass on the automated accessibility
evidence without an Orca session, as the Phase 1 record was
([REQUIREMENTS](REQUIREMENTS.md#phase-2-ux-requirements)). Still open:
the owner's review of the container screenshot baselines, and the
pre-release overhead rerun (item 0), which is not due.

**Status (2026-11-25):** no item has changed state since 2026-10-21. The same
three are open, all with the owner: the headed Chrome re-measure of the
default view ("Easy default view in Chrome", item 0), the pre-release overhead
rerun (item 0), and the approval of "Phase 2 performance closed"
([closeout](PHASE-2-CLOSEOUT.md#approval)). Neither rerun trigger has occurred
since the last pass on `f97dd6a`: the files that hold the three named functions
are unchanged apart from added exports in `src/domain/index.ts`, and the
bundled engines are the same (`@playwright/test` is still 1.64.1). Three
smaller owner items sit outside this checklist: the screen-reader checks and
the review of the first container screenshot baselines listed as remaining
evidence in [REQUIREMENTS.md](REQUIREMENTS.md#phase-2-ux-requirements), and a
review of the three advisory screenshot baselines regenerated in the container
on 2026-11-25 for the nesting trail, the sized marker glyphs and the side-panel
fix ([fixtures/README.md](../../fixtures/README.md#advisory-screenshots)). The
explorer work after item 8 is traced in
[REQUIREMENTS.md](REQUIREMENTS.md#explorer-refinements-after-the-core-atlas).

The owner's direction (2026-10-16): the Phase 1 performance regression is
resolved; the remaining Phase 2 work is done with subagents. Items with
user-visible choices get a short design for owner approval first, and
mechanical items go straight to implementation.

## Fixed scope and decisions

- The product stays the binary64 Worker CPU renderer at the `6,000,000×`
  ceiling ([ADR 0002](../decisions/0002-phase-0-renderer-zoom-and-gpu-gate.md)).
  Deep zoom, perturbation and high precision are Phase 3 and stay out.
- The browser runs only the production renderer
  ([ADR 0007](../decisions/0007-remove-reference-kernels.md),
  [ADR 0008](../decisions/0008-remove-conjugate-mirroring.md)).
- Workstream F, the generated period ≤12 catalog, is a product feature
  candidate. It ships only when its components are displayed the way the
  existing catalog markers are
  ([closeout, F](PHASE-2-CLOSEOUT.md#conditional-workstream-dispositions)).
  It shipped with item 7 ([ADR 0014](../decisions/0014-generated-catalog-core.md)).
- User-programmable colour curves remain a non-goal (PLAN §4).

## Owner design questions

All six are answered; the full decisions are under
[Owner decisions](#owner-decisions-2026-10-16).

| #   | Question                                                                          | Decision                                                                                |
| --- | --------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| Q1  | Period view scheme (PLAN §8: no "dozens of equally prominent categorical colors") | At most five emphasized periods per view, one neutral class (gates item 2)              |
| Q2  | URL schema                                                                        | Versioned query string, `replaceState` on settle (gates item 3)                         |
| Q3  | How far to expand the catalog, and how to validate it                             | The full period ≤12 core, independently cross-checked (gates items 6 and 7)             |
| Q4  | Marker density once the catalog is large                                          | About 40 interactive markers, lowest periods first, plus the list (gates item 6)        |
| Q5  | Palette acceptance thresholds                                                     | Keep the stability and multiplier palettes; numeric floors from the CVD matrix (item 2) |
| Q6  | Image regression gate                                                             | Buffer hashes gate; browser screenshots advisory (gates item 5)                         |

## Ordered backlog

Estimates are engineering days. They are planning figures and may overlap.

### Owner decisions (2026-10-16)

- **Q1:** The period view emphasizes at most **5 periods per view**, chosen by
  area in the current view, and draws every other period in one neutral
  "other periods" colour. A fixed five-colour CVD-safe palette is assigned to
  the emphasized periods in ascending period order, so a period's colour may
  change between views, and the legend always shows the mapping. Basis: on the
  frozen corpus, no view has more than 2 periods covering ≥1% of its pixels,
  or more than 6 covering ≥0.1% (320×200, production classifier). The periods
  that matter vary by view (p4/8/12/16 at 126×, p32 at the Feigenbaum point),
  so a fixed p1–p4 scheme was rejected.
- **Q2:** A versioned query string, `?v=1&c=<re>,<im>&s=<span>&view=&q=&sel=`,
  with exact decimals and `replaceState` once a view settles. Old or broken
  links fall back with a visible notice.
- **Q3:** The full period ≤12 core (workstream F), generated with a pinned
  arbitrary-precision tool and independently cross-checked, with generated
  labels plus curated names where known.
- **Q4:** A zoom-dependent cap of about 40 interactive markers, lowest periods
  first, with the catalog list reaching every entry.
- **Q5:** Keep the stability and multiplier palettes. Set numeric floors
  (minimum colour difference and contrast under simulated colour vision) from
  the passing Phase 1 CVD matrix, checked by unit tests.
- **Q6:** Deterministic hashes of colorized frames in unit tests are the gate;
  browser screenshots are advisory.
- **Palette (2026-10-17):** Okabe–Ito for the five emphasized periods, grey
  `#BBBBBB` for the rest. The non-hue cue is being chosen from a rendered
  experiment ([cue trials](https://claude.ai/artifact/HonnuCvzVG8wBKYkdk8ESW));
  the experiment recommends a texture per rank plus isolate-on-legend-focus.
- **Non-hue cue (2026-10-17):** isolate on legend focus only (option E). The
  owner rejected in-raster textures because they would conflict with the
  stripes that already carry meaning (the multiplier view). Focusing or
  hovering a legend entry dims every other period; the legend lists the
  periods in ascending order with exact numbers, and the point inspector
  states the exact period.
- **Workstream H acceptance (2026-10-17):** period 3 is accepted by margin and
  a derived rounding allowance, like periods 1 and 2, without the cycle
  verifier; ADR 0010 records it and `MI-PERF-004` names analytic closed forms.
- **Workstream H period 4 (2026-10-17):** period 4 is accepted by the same
  margin through a certified root enclosure with a proved binary64 budget,
  without the cycle verifier; ADR 0013 records it. The owner accepted the
  paper-proved Rouché enclosure with the exact sampled audit, and the
  engine-dependent last bits.
- **Workstream H:** adopt period 3 now and period 4 after a rigorous error
  bound ([spike](WORKSTREAM-H-SPIKE-2026-10-16.md)); item 8 below.
- **Item 7 (2026-10-17):** add a find field above the period groups that
  filters by label, id or ray numerators (no roving tabindex); label every
  generated entry by its rays ("Period 4, rays 6/15 and 9/15"), with the
  curated names kept only for the five named components; after a list
  activation on a narrow layout, show a short in-panel confirmation next to
  the list (optionally with a link that scrolls to the canvas), and leave
  focus where it is.
- **Item 7, generator (2026-10-17):** prove which ray pair lands at which
  centre (evidence of the association is not enough); run the full
  regenerate-and-cross-check in CI only when the catalog or its tools change
  and on pushes to main; keep the collision-limited marker counts (29 on
  desktop, 16 on a phone at the default view); accept the measured first open
  of the period-12 group (47–55 ms in Firefox).

### 0. Worth doing now

- [ ] **Before release:** rerun the analytic-path overhead gate,
      `tools/benchmark/cold-workers.ts` in both bundled engines against the
      same commit with the analytic call removed, after any change to
      `TriggeredRowKernel.classifyRow`, `classifyTriggeredOrbitInto`,
      `classifyGatedAnalyticInto`, or a browser engine upgrade (ADR 0010,
      amendment of 2026-10-21). `tools/benchmark/fallback-overhead.ts` (Node)
      stays a diagnostic and the only measurement of the coarse pass. Last
      run: 2026-10-21 on `f97dd6a`, pass
      ([evidence](../../evidence/phase-2/2026-10-21-f97dd6a-browser-overhead-gate/summary.md)).
      Checked 2026-11-25 on `7d0d4d5`: the kernel sources and the pinned
      engines are unchanged since `f97dd6a`, so no rerun is due. A
      Chromium-only directional rerun in a loaded cloud container (Chromium
      158, not the bundled 156; Firefox not measured) was inconclusive and is
      not a gate run
      ([evidence](../../evidence/phase-2/2026-11-25-7d0d4d5-browser-overhead-gate-chromium/summary.md)).
      Since 2026-12-08 a change that leaves every classified pixel unchanged
      needs only a limited same-or-better A/B test (owner decision; ADR 0010,
      amendment of 2026-12-08); the full rerun stays due for a change of
      output or an engine upgrade.
- [x] **Node fallback-overhead gate (owner):** far-exterior +7.0% [+5.9%,
      +9.9%] and weak attraction +3.7% in Node after the 2026-10-20 kernel
      change, while both browsers measured the far-exterior view faster and
      weak attraction unchanged within noise. Decided 2026-10-21: the browsers
      are the gate, Node a diagnostic (ADR 0010, amendment of 2026-10-21).
      First browser gate run: pass in both engines; default view +1.3%
      (Firefox) and −2.4% (Chromium) against the build without the analytic
      call.
- [x] **Flake watch** (all unrelated to item 8; each failed once under heavy
      load on 2026-10-17 and passed on rerun). `classify-rows-allocation.test.ts`
      failed its GC-count assertion `bandOnlyGc ≤ scalarGc + 1` with 2 against
      ≤ 1 at load around 8: it fails when the band-only baseline collects more
      often than the classifier, which is noise in GC delivery under load (extra
      kernel allocation would raise `scalarGc` and make it pass, and
      `classifyPeriodFourInto` allocates no objects). `verifier-prefix.test.ts`
      hit its 5 s timeout at load around 20; it calls only `verifyCycleInto`
      and its reference, and the plan did not touch `verifier.ts`.
      `period-three-gate.test.ts` failed its grid test once at load 12–17
      during the item 8 fix wave and passed at load about 5. Rerun on a quiet
      machine before treating any of them as a regression.
      Done 2026-10-21 on `f97dd6a`: the three files passed five consecutive
      runs (10 of 10 tests each) at a 1-minute load of about 2, and in the
      full `npm run check` (931 of 931) just before; closed as load noise.
- [x] **Inspector source label for period 4** (owner wording decision). The
      inspector says "Analytic closed form" for the certified period-4 solve,
      which is not a closed form (ADR 0013 Decision 5). Options: "Analytic
      (closed form or certified solve)", or a label per flag. Changing it also
      changes the period 1–3 e2e strings and the pending selected-marker
      baseline.
      Decided 2026-10-18: a label per method. Periods 1–3 keep "Analytic
      closed form"; period 4 says "Certified analytic solve". The period 1–3
      e2e strings are unchanged.
- [x] **Confirming release session on the mirror-free build** (owner screen
      time, about 19 minutes headed). Done 2026-10-20 on `d3d0490` (branded
      Chrome 155.0.8059.84 and Firefox 158.0, headed, 24 warm pairs,
      [evidence](../../evidence/phase-2/2026-10-20-d3d0490-release/summary.md)).
      Every budget passes in both browsers except Chrome
      `mi-easy-default-full`: stable 292.6 ms against 250 ms (Not met);
      Firefox 198 ms. Recorded in the
      [closeout](PHASE-2-CLOSEOUT.md#confirming-release-session-2026-10-20);
      the "Phase 2 performance closed" approval stays blank until the next
      item is done.
- [x] **Easy default view in Chrome: optimize the analytic paths, re-measure**
      (owner decision 2026-10-20: optimize the analytic paths' cost on the
      views they mostly refuse, adopt 8 bands per worker, re-measure, then
      decide the budget). Directional paired runs on 2026-10-20 (bundled
      browsers, not committed evidence): the mirror-free build `47f07b5`
      already runs the default view at about 275 ms in Chrome (the 238 ms
      projection did not hold); the analytic period-3 work adds 6-9% in Chrome
      and the period-3 plus period-4 work about 27% in Firefox on that view;
      in Firefox the period-3 gates also cost about 10% on
      `mi-easy-exterior-heavy`, above ADR 0010's 5% limit (measured in Node
      only). Re-measure with `npm run evidence:release` in both browsers, then
      decide whether the budget or the code changes. Analytic-path work done
      (commits `fe68c59`, `ab73117`, `af4522b`; directional default-view
      wall ratio against `b642fd6` 1.227 in Chromium and 1.237 in Firefox,
      stable medians 194.4 and 197.0 ms in the bundled headless browsers;
      [evidence](../../evidence/phase-2/2026-10-20-ab73117-analytic-cost/summary.md)).
      Re-measured headed on 2026-11-29 on `eb231de` (branded Chrome
      158.0.8127.88 and Firefox 161.0, 22 warm pairs): stable 195.6 ms in
      Chrome and 143.5 ms in Firefox against 250 ms; every other budget passes
      in both browsers
      ([evidence](../../evidence/phase-2/2026-11-29-eb231de-release/summary.md)).
      No budget change is needed.
- [x] **Merge PR #25** (owner). Merged 2026-10-18 (`5a4c611`). This also clears the Dependabot `source-map-js`
      alert on `main`.
- [x] **Review the five catalog annotations' wording** (`catalog/curation.v2.json`) (owner).
      Approved 2026-10-18 after the literature-nomenclature pass; references to
      the terms are kept out of the annotation text.
- [x] **Phone feedback after a list activation** (decided 2026-10-17:
      an in-panel confirmation; built in item 7). At 320 px the catalog panel stacks below the canvas and the
      inspector, and the "Zoomed to" toast sits inside the canvas stack, so a
      tap on an entry changes things only off-screen. Either scroll the canvas
      into view on narrow layouts (focus stays on the button and leaves the
      viewport), or show a short confirmation in the panel next to the list.
      The list grows long at item 7.
      Done 2026-10-17 (item 7, ADR 0014): at 68rem and narrower a list
      activation shows "Zoomed to …" with a Show the view button, sticky at
      the bottom of the panel; it is not a live region (the toast announces
      once), and focus stays on the entry.
- [x] **Controls bar at 1280 px.** The Pan and Zoom area buttons overlapped the
      Quality select. The overlap did not depend on the catalog panel. Cause:
      above 68rem the bar was `nowrap` and `.controls__fields` had `min-width: 0`,
      so the fields shrank below their content and spilled over the actions. The
      bar now wraps at every width and the fields keep their content width; the
      scenario "keeps controls-bar controls from overlapping at desktop and phone
      widths" pins it at 320, 1024, 1280, 1366 and 1440 px.
- [x] **Deep-view first frame: re-diagnosed, no coarse change.** The
      [coarse-budget study](COARSE-BUDGET-STUDY-2026-10-16.md) found that the
      6,000,000× view's unresolved half is period-4 interior the stable pass
      also misses; H's period-4 path (item 8) is the fix. The depth ramp
      (`src/render/coarse-budget.ts`) stays unwired at today's 256.
- [x] **Coarse budget at the Feigenbaum view (optional).** At 2,500× the
      coarse frame leaves 20.2% of resolvable pixels unresolved (4.8% at a
      512 budget); 126× leaves 6.5%. A depth ramp starting at 1,000× barely
      reaches 2,500× (about 10% of its rise) and does not reach 126×. Decide
      whether a per-view or per-profile coarse budget is worth its
      coarse-frame time; the per-budget costs are already in the study's
      Part 1 tables.
      Decided 2026-10-18: not adopted; the coarse budget stays 256. The gap
      lasts one coarse frame and the stable pass closes it. The figures predate
      period 4 (item 8). Reopen only on a user-visible first-frame complaint.
- [x] **Bands per worker.** Measure `BANDS_PER_WORKER` (`src/worker/tile-pool.ts`)
      at 8 and 16 against 4 with
      `npm run evidence:release -- --compare name=dist:<dir>`. Adopt only on a paired win with no budget regression. Estimate: 1.
      Done 2026-10-20 ([evidence](../../evidence/phase-2/2026-10-20-d3d0490-release/summary.md)):
      8 adopted (commit `b642fd6`): paired wins of 6-8% on three Chrome
      views and one Firefox view, no significant loss, zero parity
      mismatches. 16 rejected: losses on `mi-easy-exterior-heavy` in both
      engines and on two Chrome views.
- [x] **Memory high-water (`MI-PERF-006`).** Harness pass landed 2026-10-17 (main-thread JS heap in Chromium; `retained` and Firefox not measured headless). It was the one performance
      requirement never measured in the release browsers. Add a
      per-engine high-water figure to the release harness. Estimate: 1–2.
      Decided 2026-10-18 (Firefox gap): the requirement passes on the
      branded-Chrome `retained` figure from the owner's screen session;
      Firefox is recorded as unmeasured, and a manual `about:memory` reading
      is the reopen path.
      Done 2026-10-20 ([evidence](../../evidence/phase-2/2026-10-20-d3d0490-release/summary.md)):
      Chrome retained high-water 24.3 MiB (`mi-easy-default-full`),
      main-thread JS heap 2.6 MiB; Firefox not measured (no API over
      WebDriver BiDi).
- [x] **Corpus rationale corrections.** `mi-fallback-weak-attraction` is
      period 3 (|λ| 0.848–0.902), not period 6. The left half of
      `mi-scale-6mx-basilica-rim` is period-4 interior, not near-parabolic
      exterior ([H spike, side finding 1](WORKSTREAM-H-SPIKE-2026-10-16.md#side-findings)).
      Correct the rationale text only; the frozen view parameters stay. 0.5.
- [x] **E2E flake watch.** Three different tests each failed once in a full
      headless run and passed alone (2026-10-16/17, all while other agents
      loaded the laptop): Firefox "pans from a catalog marker…", Chromium
      "marks and describes arbitrary … points", Firefox "catalog markers are
      keyboard-selectable" (each two to four times by 2026-10-17); and Chromium "render traces carry delivery provenance…" once, at the recolor assertion (`originComputeId` 4 against an expected 2). Rerun the suite on a quiet machine with
      `--repeat-each 5`; fix any test that still fails (waits on fixed
      timeouts rather than state). 0.5–1. Root cause found for the Chromium
      one (2026-10-17): `resetView` in `src/ui/application.ts` does not
      invalidate `state.activeInspectionRequestId`, so a slow inspection
      reply arriving after Reset re-selects the point. That is a real app
      race: fix it in `resetView` and make the test await the inspection
      result before Reset.
      Done 2026-10-17: Reset now invalidates the pending inspection and ends a
      drag in progress; the catalog overlay keeps its marker buttons across
      redraws (the cause of both Firefox flakes and of lost keyboard focus);
      the provenance flake was not reproduced. Probable cause: the page closes a
      render trace in a `requestAnimationFrame` after it sets
      `data-render-stage="stable"`, so the test could read the ring before the
      newest trace closed and take an older computed trace as the cached one.
      The test now waits for the settled request's own trace, and prints the
      trace ring from both the recolor and the in-flight replay assertions; the
      coarse and stable order test waits for the presented marks of the request
      on screen; the folded first-use flow is marked slow. The full suite
      passed `--repeat-each 3 --workers 8` beside eight busy loops (225 passed,
      3 skipped, 0 failed, both engines). Not run: `--repeat-each 5` on a quiet
      machine (substituted by the loaded run; the owner accepted the substitution
      on 2026-10-18).
- [x] **Catalog marker target size at 320 px.** axe reports a `target-size`
      violation on catalog markers at 320 px width (for example the button
      "Airplane component, period 3"), found while planning item 3. Enlarge the hit
      target without changing the drawn marker, and add axe to the 320 px
      reflow test. 0.5–1.
      Done 2026-10-17: below 28rem (448 px) period-4 markers use their 24px dot
      as the hit target; above it they keep 44 px (axe fails at 440 px with the
      44 px box and passes at 448 px). Their focus ring clears the diamond tips.
      axe runs at 320, 375 and 430 px, each in its own single-viewport test (kept
      out of the multi-viewport reflow test, which would exceed 30 s under load).
- [x] **E2E in-flight replay.** Assert an `inflight-replay` frame naming the
      active computation in the browser provenance test (final-review M6). 0.5.

### 1. Palette acceptance (PLAN item: tune palettes and legends)

**Trace:** proposed `MI-UX-021`; `MI-UX-011`, `MI-UX-016`. **Estimate:** 3–4.
**Needs:** Q5.

- [x] Define the numeric acceptance: luminance monotonicity of the stability
      ramp, minimum ΔE between the escaped, unresolved and interior classes
      under protan, deutan and tritan simulation, and label contrast over the
      raster.
- [x] Unit-test those thresholds from the `colorize.ts` output (no browser).
- [x] Derive the legend swatches from the same palette functions; today they
      are CSS and can drift.
- [x] Re-run the CVD matrix and axe on any palette change and record the
      evidence under `evidence/phase-2/`.
- [x] Floors accepted by the owner 2026-10-18 (`MI-UX-021` has no remaining
      evidence).

**Done when:** each view's palette has numeric thresholds that a unit test
checks, and the legend cannot drift from the rendered colours.

### 2. Refine the multiplier, stability and period views

**Trace:** proposed `MI-UX-018`; `MI-UX-010`. **Estimate:** 2–3. **Needs:**
Q1, item 1.

- [x] The period view emphasizes the (at most 5) periods covering the most
      area in the current view, coloured from a fixed five-colour CVD-safe
      palette in ascending period order; every other period is one neutral
      colour (Q1). (Before this item, `src/domain/semantic.ts` gave every period
      its own hue.) The per-view ranking needs the frame's period histogram at
      colorize time, so a pan or zoom can recolour without reclassifying.
- [x] Legend numeric scales for κ and |λ|; the period key lists exactly the
      emphasized classes plus "other".
- [x] Update `DEFINITIONS`, the colorizer byte-parity test, and the e2e legend
      assertions; bump the semantic algorithm version only if cached fields
      change.

**Done when:** the period view follows PLAN §8 and every legend entry states
what its colour means numerically.

### 3. Shareable versioned URLs

**Trace:** `MI-UX-019`. **Estimate:** 3–4. **Needs:** Q2.

- [x] A short ADR for the URL schema
      ([ADR 0009](../decisions/0009-shareable-url-schema.md)).
- [x] A pure `encodeShareState`/`decodeShareState` module: versioned, exact decimals,
      clamped to the zoom bounds, and falling back to the default view with a
      visible notice on a malformed or unknown-version URL; unit tests
      (`src/ui/share-state.ts`, `src/ui/share-link.ts`).
- [x] Wire it into `application.ts`: restore on load, debounced
      `replaceState` once a view settles.
- [x] A keyboard-operable "copy link" control with a live-region
      announcement.
- [x] E2E in both engines: round trip, malformed URLs, version mismatch.
- [x] Keep the benchmark `?perf=1` hook separate, or fold it in, and record
      which. Kept separate (ADR 0009): `perf=1` is orthogonal to a share
      link, and the harness's `view=<re>,<im>,<spanY>&quality=` still applies
      to a URL without share fields, so `--compare` against earlier builds
      keeps working.

**Done when:** a copied link reopens the same view, semantic view, quality
profile and selection, and an old or broken link degrades visibly, never
silently.

### 4. Catalog schema and tests

**Trace:** PLAN §3.3, §11. **Estimate:** 2.

- [x] Schema v2: per-entry `residual`, `method` and `provenance` (generator,
      loader, `npm run catalog:check`). Done:
      [ADR 0011](../decisions/0011-catalog-schema-v2-and-stable-ids.md),
      `catalog/components.v2.json`, `src/catalog/schema.ts`.
- [x] A catalog unit test: unique ids, exact period, ray pairs, schema.
      Done: `tests/unit/catalog/` and `npm run catalog:test`.
- [x] A stable id scheme that survives regeneration (today's `mi-p4-NN` is
      ordinal). Done: `mi-p<p>-<a>-<b>` from the parameter ray pair; v1 ids
      stay as aliases, `v` unchanged (ADR 0011, ADR 0009 amendment).
- [x] Record internal and angled addresses for the six period-4 entries that
      lack them, or state why not. Done: generated from the rays (kneading
      sequence, Schleicher denominators, tuned sub-wakes), listed in ADR 0011.

**Done when:** every catalog entry carries its validation residual and
provenance, and a unit test guards the file.

### 5. Semantic and image regression tests

**Trace:** `MI-VER-UX-006` (proposed as `MI-VER-UX-001`); PLAN §7. **Estimate:** 4–5. **Needs:**
Q6; after items 1–2 to avoid churn.

- [x] A policy note: which fixtures are golden, who regenerates them, and how
      a reviewed change is recorded. Done:
      [fixtures/README.md](../../fixtures/README.md#golden-fixture-policy).
- [x] Colorized-buffer goldens per view (default plus two zoomed views) in
      unit tests. Done: `fixtures/colorized-golden.v1.json`,
      `tests/unit/render/colorized-golden.test.ts`.
- [x] Browser screenshot baselines for 3 views × 2 engines in the pinned
      Playwright container, as advisory checks or a gate per Q6. Done:
      advisory, `tests/visual/` with its own configuration
      (`npm run test:visual:container`) and a non-gating CI job.
- [x] UI-state baselines: catalog overlay and a selected marker (advisory,
      `tests/visual/`).
- [x] Document every fixture in `fixtures/README.md` and wire the checks into
      `npm run check` (`catalog:test`, `fixtures:golden:check`; the golden
      unit tests run in `test:unit`).

**Done when:** a change to any view's pixels fails a test unless its golden
is regenerated in the same reviewed commit.

### 6. Catalog navigation and annotations

**Trace:** `MI-UX-020`; `MI-UX-006`, `MI-UX-015`, `MI-PERF-008`.
**Estimate:** 6–9. **Needs:** Q4, item 4.

- [x] A catalog panel: entries grouped by period; activating one zooms to it
      and selects it; keyboard operable. Done: `src/ui/catalog-panel.ts`,
      [ADR 0012](../decisions/0012-catalog-navigation-and-marker-density.md).
- [x] Per-entry annotation text (an optional schema field) and a short
      glossary for internal and angled addresses and rays. Done: `annotation`
      (at most 280 characters) in schema v2 and `catalog/curation.v2.json`,
      five curated, named by the literature (owner decision 2026-10-18: "1/3-bulb
      (Douady rabbit)"); the glossary in the catalog panel
      (`src/ui/catalog-glossary.ts`) defines the parameter ray pair.
- [x] References (owner decision 2026-10-18): see the
      [ADR 0012 amendment](../decisions/0012-catalog-navigation-and-marker-density.md#amendment-2026-10-18-references).
- [x] A marker density policy (Q4) with a stable focus order; handle label
      collisions. Done: `src/ui/marker-density.ts`: at most 40 markers,
      lowest periods first, catalog focus order, colliding labels hidden.
- [x] A viewport-indexed lookup so thousands of centres need no full scan.
      Done: `src/catalog/viewport-index.ts`; at the default view it examines
      53 of 4,016 synthetic entries.
- [x] Accessibility tests for the panel: axe, forced colours, 320 px reflow.
      Done: `Catalog panel (MI-UX-020)` in Firefox and Chromium.

**Done when:** every catalog entry is reachable by list and keyboard, and the
marker count stays bounded at any zoom.

### 7. Generated period ≤12 catalog (workstream F as a product feature)

**Trace:** `MI-PERF-003`, `MI-PERF-008`, `MI-VER-PERF-003`; reopens
[ADR 0004](../decisions/0004-catalog-disposition.md). **Estimate:** 7–10.
**Needs:** Q3, items 4 and 6.

- [x] A generator for exact-period centres through period 12 with a pinned
      arbitrary-precision root isolator. Done: `tools/catalog_certify.py`
      (ball arithmetic, Krawczyk test, divisor exclusion) and
      `tools/generate_catalog_core.py`, standard library only, about 100 s;
      [ADR 0014](../decisions/0014-generated-catalog-core.md).
- [x] An independent cross-check: counts per period against the known totals,
      residuals, exclusion of divisor periods, conjugate closure. Done:
      `tools/crosscheck_catalog_core.py`, exact integer arithmetic and
      Rouché's theorem at every stored centre, and `tools/crosscheck_rays.py`,
      which proves that for c at each centre the pair's two dynamic rays land
      together at a repelling periodic point, so that with the wake theorem
      every pair's parameter rays are proved to land at the root of its
      centre's component (owner decision 2026-10-17); about 3 minutes in parallel. The
      `Catalog core` workflow runs both when the catalog or its tools change
      and on pushes to main.
- [x] Generated labels, plus curated names where they exist; the encoded size
      budget (≤256 KiB) and a loader off the main thread. Done:
      `catalog/core.v1.bin`, 136,560 bytes; `src/worker/catalog-core.worker.ts`.
- [x] Display through item 6's markers and panel.
- [x] Lazy period groups (ADR 0012): a group of more than 8 entries builds
      its buttons on first open. Over the real 4,016-entry catalog, add an
      e2e for build on first open, no duplicates on re-open, and a link
      `sel=` to an entry in an unbuilt group marking it current once built.
      Measure the main-thread time to build the 2,010-entry period-12 group,
      which `setSelected` builds synchronously on any selection in it.
      Done: `Catalog core (ADR 0014)` scenarios; 34–39 ms in Chromium and
      47–55 ms in Firefox.
- [x] Asynchronous catalog hand-over. A loader off the main thread means the
      index and the panel can no longer be built at mount from a synchronous
      import (`application.ts`). Add an update path (for example
      `catalogPanel.setGroups` and an index swap) and decide what the panel
      shows while loading. Done: `catalogPanel.addGroups`, an index swap, and
      "Loading periods 5 to 12…" where the groups will appear.
- [x] Keyboard efficiency in long groups: a find field filtering by label, id
      or ray numerators (owner decision 2026-10-17; no roving tabindex).
      Done: `src/catalog/find.ts`.
- [x] Screen-reader verbosity: replace the per-entry `aria-describedby` hint
      with one description on the region or on each list, and include the
      panel at full size in the manual screen-reader record. Done: one
      description on the region; PHASE1-HOME-TEST step 3 (owner to run).
- [x] Scroll the current entry into view inside its 20rem list when the
      selection comes from a marker or a link, without moving focus.
- [x] Q4 measurement on real geometry (the synthetic centres are not real).
      Record the placed-marker count at the default and representative zooms
      on desktop (922×576) and phone (300×225) canvases. If collisions leave
      far fewer than about 40, decide whether to keep walking periods. Check
      the label-width estimate against real generated labels ("Period 12,
      rays a/4095 and b/4095" hits the 11rem maximum), and whether 40 markers
      is too dense on a phone canvas. Done: 29 and 16 at the default view;
      the walk is kept (the phone saturates at 18 even over all 4,016); labels
      measure 9.5–13.7rem, so the maximum is 14rem (ADR 0014).
- [x] Sizes: the generator's cross-check asserts that `componentSizeEstimate`
      is finite and greater than 0 for every entry.
- [x] E2e at scale: a marker left off by the policy; selecting from the list
      an entry the policy had left off, which forces it in and exercises the
      JS re-plan that CSS alone cannot pass; and a re-check of the
      data-dependent preconditions (the `.catalog-marker--label-hidden` count
      and the compact pairs). Done (Period 5, rays 7/31 and 8/31):
      `selects from the list an entry the policy left off, and a link forces it in`.
- [x] Labels by rays for every generated entry, period 4 included
      ("Period 4, rays 6/15 and 9/15"); curated names only for the five named
      components (owner decision 2026-10-17; ADR 0011).
- [x] An ADR 0004 amendment recording the product decision.
- [x] Owner: regenerate the advisory `catalog-overlay.png` and
      `selected-marker.png` baselines in the container for both engines
      (`npm run test:visual:container`, with the owner's update flag), since
      the default view now shows 18 more markers (`fixtures/README.md`).
      Done 2026-10-20 (commit `5fe077d`): all ten baselines regenerated at
      `d3d0490` in both engines.

**Done when:** the full core ships, is validated independently, stays within
its size budget, and is displayed like the curated markers.

### 8. Algebraic period-3/4 classification (workstream H)

**Trace:** `MI-PERF-001`, plan §3 answer-change rule. **Estimate:** p3 3–4;
p4 3–5 more. **Basis:** [H spike](WORKSTREAM-H-SPIKE-2026-10-16.md).

- [x] **Period 3:** add the closed form λ = 4(c+2) ± 4i·c·√(4c+7) as an
      analytic fast path beside the period-1/2 ones, with a written error
      budget and, if practical, a Lean statement next to `PeriodThreeLocus`. Done: [ADR 0010](../decisions/0010-analytic-period-three.md), [PERFORMANCE-MATHEMATICS §11](../PERFORMANCE-MATHEMATICS.md#11-period-3-closed-form-workstream-h-adr-0010).
- [x] Place the test so early escapers never pay it (the spike measured
      3–8% fallback overhead on the far exterior against a 5% limit). Done: first scanning iteration; straight-line gate in the scalar kernel, a per-row Re c window in the row kernel (the stable pass); Node [overhead](../../evidence/phase-2/2026-10-17-1bffe34-period-three-overhead/summary.md) within 5%.
- [x] Evidence codes and flags for the analytic source; regenerate the golden
      kernel fixture in the same commit, with oracle evidence for every
      changed pixel (unresolved → attracting). Done: [adjudication](../../evidence/phase-2/2026-10-17-9c1471e-period-three-adjudication/summary.md), 19,216 changed pixels, 0 unsupported.
- [x] A release-harness run in both browsers. Done 2026-10-20 (`d3d0490`,
      which includes periods 3 and 4): 0 hash mismatches between the hook and
      plain arms in both browsers, and hook overhead within 5% (pooled
      plain/hook 1.002 [0.986, 1.011] in Chrome, 0.993 [0.970, 1.014] in
      Firefox); the Easy-view cost it exposed is the open item in section 0
      ([evidence](../../evidence/phase-2/2026-10-20-d3d0490-release/summary.md)).
- [x] **Period 4, after a rigorous root-error bound** (Kantorovich, or a cusp
      exclusion disk): the cubic solve inside the component boxes. This also
      resolves the unresolved half of the 6,000,000× basilica-rim view. Done: [ADR 0013](../decisions/0013-analytic-period-four.md), a certified root enclosure with a proved binary64 budget ([PERFORMANCE-MATHEMATICS §12](../PERFORMANCE-MATHEMATICS.md#12-period-4-cubic-with-a-certified-root-workstream-h-adr-0013)); [adjudication](../../evidence/phase-2/2026-10-17-cf414cc-period-four-adjudication/summary.md): 12,435 changed golden-raster pixels and all 327,680 pixels of the 6,000,000× view's left half at 1024×640, 0 unsupported; Node [overhead and gain](../../evidence/phase-2/2026-10-17-cf414cc-period-four-overhead/summary.md).

**Done when:** the hard views gain as the spike measured, in the browsers, and
every changed pixel is adjudicated against the oracle.

## Requirements added in Phase 2

All landed in [REQUIREMENTS.md](REQUIREMENTS.md) and the SysML model:

- `MI-UX-018` Period view emphasis: added with items 1 and 2.
- `MI-UX-019` Shareable state: added 2026-10-16 with item 3.
- `MI-UX-020` Catalog navigation: added 2026-10-17 with item 6.
- `MI-UX-021` Palette acceptance: added with item 1.
- `MI-VER-UX-006` Image regression (proposed as `MI-VER-UX-001`, which the
  SysML model already uses for the first-use verification case): added
  2026-10-17 with item 5.

## Not in Phase 2

These remain a performance and maintenance backlog, each with its own reopen
condition in the closeout:

- overlapping the coarse and stable passes;
- weak-attraction early acceptance (research track L);
- the dormant Firefox B bisect, reopened only on a missed budget;
- the 2% always-on overhead check, which needs a recorder-free build;
- TypeScript 7, once `typescript-eslint` supports it.
