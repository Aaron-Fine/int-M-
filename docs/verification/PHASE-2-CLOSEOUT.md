# Phase 2 performance closeout

- Assessment date: 2026-10-15
- Production baseline: `main` after PR #23 (`93a701f`) plus the
  `phase-2/closeout` branch (observability integration, evidence runners,
  and this record).
- Declared target hardware: the i7-1185G7 laptop (4 cores / 8 threads,
  16 GB, Fedora 44, AC power, balanced platform profile). Every
  release-protocol run below ran there in branded stable Chrome 155 and
  Firefox 157, headed, with the session kept awake by
  `kde-inhibit --screenSaver --power`.
- Status: **Approved 2026-11-29.** Every decision in the
  [approval](#approval) at the end of this record is filled in; the last,
  "Phase 2 performance closed", was approved on the 2026-11-29 release
  session. **Phase 2 as a whole was closed 2026-12-04**
  ([Phase 2 closeout disposition](#phase-2-closeout-disposition)).

Status vocabulary follows the [Phase 0/1 closeout](PHASE-0-1-CLOSEOUT.md):
**Pass**, **Partial**, **Not met**, plus **Proposed** for a drafted decision
awaiting approval.

## Exit criteria (plan §12, final Phase 2 exit criteria)

| Criterion                                                                                                                               | State                                                                                                       | Evidence and disposition                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| --------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Required workstreams meet their gates in both stable browsers; every conditional experiment has a recorded accept/reject disposition    | **Partial**                                                                                                 | A, C, D pass in both browsers. **B is not met in Firefox** and is superseded for users by C (owner decision 2026-10-16; see B). Dispositions are decided below. [Required workstreams](#required-workstreams); [conditional dispositions](#conditional-workstream-dispositions).                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| The required path achieves ≥2× on declared worst hard cases and the frozen absolute latency budgets                                     | **Pass** (budgets approved 2026-10-16; every budget met in both browsers in the 2026-11-29 release session) | Hard-known cases 4.02×–11.05× (Chrome) and 10.97×–23.55× (Firefox) faster than the previous default, every BCa lower bound above 3.7×. The approved budgets are met in both browsers on the shipping build (2026-11-29, `eb231de`; [confirming release session (2026-11-29)](#confirming-release-session-2026-11-29)). The 2026-10-20 session had missed the Easy stable budget on `mi-easy-default-full` in Chrome (292.6 ms against 250 ms); it measures 195.6 ms after the analytic-path work.                                                                                                                                                                                                                                  |
| Categorical results satisfy the high-precision oracle/holdout contract; reviewed conservative changes from legacy output are documented | **Pass**                                                                                                    | As of 2026-10-15 the default kernel was bit-identical to the reference lag scan on every frozen-corpus pixel at the shipping raster. Since 2026-10-17 that holds except the analytic period-3 and period-4 classes (ADR 0010, ADR 0013), whose every changed pixel is dd-adjudicated ([period 3](../../evidence/phase-2/2026-10-17-9c1471e-period-three-adjudication/summary.md), [period 4](../../evidence/phase-2/2026-10-17-cf414cc-period-four-adjudication/summary.md)); outside them no stratum's holdout disagreement can change; all 572 release stable-canvas hash pairs match. Conservative changes from pre-Phase-2 output are the PR 3 verifier reductions, oracle-adjudicated in `orbit-oracle-adjudication.test.ts`. |
| If F ships, the dynamic catalog UI passes accessibility validation; otherwise the curated layer's Phase 1 validation stands             | **Pass**                                                                                                    | F shipped (ADR 0014). The `Catalog panel (MI-UX-020)` and `Catalog core (ADR 0014)` axe scenarios and `MI-PERF-008` pass in Firefox and Chromium; the full-size screen-reader check was not run, and the owner accepted the automated accessibility evidence without it on 2026-11-29, as in Phase 1 (PHASE1-HOME-TEST, Accessibility step 3).                                                                                                                                                                                                                                                                                                                                                                                     |
| Mathematics, requirements, ADRs, implementation, generator, evidence, and SysML views agree                                             | **Pass**                                                                                                    | [Document agreement](#document-agreement); see also [Post-assessment notes (2026-10-17)](#post-assessment-notes-2026-10-17).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| Every experiment that did not ship is recorded with its measurements and kill rationale                                                 | **Met**                                                                                                     | [Conditional dispositions](#conditional-workstream-dispositions) with the evidence in [WORKSTREAM-DISPOSITIONS.md](WORKSTREAM-DISPOSITIONS.md) and [STAGE-A-GATE-ANALYSIS.md](STAGE-A-GATE-ANALYSIS.md).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |

## Required workstreams

### A — corpus, timing, bounded observability

Gate (plan §5): `Reproducible runs in stable Chrome and Firefox;
cache/replay/cancel sources distinguishable`. **Pass.**

- Reproducible runs: the release-protocol Stage A run completed in both
  branded browsers against one build
  ([evidence](../../evidence/phase-2/2026-10-11-59926c5-watched-lag-release/summary.md)).
- Sources distinguishable: the observability integration (frame provenance,
  compute identity, worker and band timing, acknowledgment and quiescence)
  landed on this branch, and the operational suite
  ([evidence](../../evidence/phase-2/2026-10-15-9e70551-operational/summary.md))
  drove 50 interactions per distribution through the real UI in both
  browsers with **zero provenance violations**:

| Distribution (per browser, n = 50)   | Chrome median (p95) | Firefox median (p95) |
| ------------------------------------ | ------------------- | -------------------- |
| Cancel acknowledgment                | 8.6 ms (16.4 ms)    | 1.0 ms (2.0 ms)      |
| Cancel to child quiescence           | 8.6 ms (16.4 ms)    | 5.0 ms (7.0 ms)      |
| In-flight replay, request to present | 45.6 ms (100.4 ms)  | 53.0 ms (94.0 ms)    |
| Recolor, request to present          | 41.3 ms (61.2 ms)   | 40.5 ms (54.0 ms)    |
| Semantic cache, request to present   | 24.1 ms (32.7 ms)   | 36.0 ms (46.0 ms)    |

Firefox coarsens timers to 1 ms. In Chrome the acknowledgment waits for the
worker's next row yield, so it lands with quiescence.

Overhead (plan §8: opt-in diagnostics ≤5%; the always-on recorder ≤0.2 ms
per frame and ≤64 KiB retained), paired BCa on the pooled median log-ratio:

| Opt-in mode                                                                                                                                          | Chrome pooled Δ [95% BCa]                                                                                                     | Firefox pooled Δ [95% BCa]                                                                                                                                                                      |
| ---------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `?perf=1` hook on the production kernel, 88 pairs per case ([Chrome](../../evidence/phase-2/2026-10-15-9e70551-overhead-hook88-chromium/summary.md)) | −0.71% [−4.83%, +4.32%]: **within 5%**                                                                                        | 21 pairs per case, 273 pooled ([release session](../../evidence/phase-2/2026-10-16-8b9d091-release/summary.md)): plain/hook 0.987 [0.961, 1.000], so the hook costs at most 4.1%: **within 5%** |
| `?perf=1&perfCounters=1` (instrumented legacy-scan kernel in both arms)                                                                              | −6.00% [−7.92%, −4.71%] ([evidence](../../evidence/phase-2/2026-10-15-9e70551-overhead-counters-chromium/summary.md)): within | +9.45% [+3.02%, +13.18%] ([evidence](../../evidence/phase-2/2026-10-15-9e70551-overhead-counters-firefox/summary.md)): **exceeds 5%**                                                           |

The hook shows no measurable cost in either browser. The Firefox interval
comes from the 2026-10-16 release session's 273 pooled pairs, which replace
the 88-pair run that was refused on a locked session. The release session's
Chrome pooled result agrees: plain/hook 0.996 [0.981, 1.007]. The counters mode cost about 10% in Firefox, so under plan
§8 ("If a metric exceeds the budget, move it to an offline experiment") it
is now **offline only** (owner decision, 2026-10-16): the browser has no
`perfCounters` parameter and no counters on the worker protocol, and the
counts came from `npm run bench:lag-comparisons` (removed 2026-10-16, ADR 0007) and the tournament judge
(a counted `CpuRenderer` render classifies in process). Retention and recorder cost are in each overhead summary.

### B — allocation-free scalar kernel

Gate (plan §5): `≥10% classifier or ≥8% end-to-end improvement in both
browsers; semantic parity`. **Not met in Firefox** (pass in Chrome).

Release whole-build comparison
([evidence](../../evidence/phase-2/2026-10-15-9e70551-b-gate/summary.md)): the
pre-PR-2 build `a6e1838` against the current build, both arms on the
`legacy-scan` reference kernel with mirroring off, reached through the real
pointer UI, 21 warm pairs per case.

- **Chrome:** every case improves; paired classifier improvement 25.9%–46.5%
  on hard-known views and 9.9%–76.3% elsewhere; no regression flag.
- **Firefox:** easy views improve (classifier 49%–78%), but six release-gate
  cases are **27%–51% slower** on the current build (BCa-flagged), e.g. 126×
  7.8 s → 10.9 s classifier.

The comparison mixes PR 2 with every later change to the legacy-scan path
(verifier, renderer-path bundle), so it bounds rather than isolates PR 2,
and the regression sits in the reference mode, not in what users run: the
production default is 4.7×–26× faster than this same legacy mode in Firefox
(Stage A above). **Disposition (owner decision, 2026-10-16): B is not met in
Firefox and is superseded for users by C** (the watched-lag kernel keeps PR
2's allocation-free structure). The cause of the SpiderMonkey legacy lag-scan
slowdown was not isolated: it may be PR 2 itself or shared code (verifier,
renderer path). The follow-up is dormant: reopen only if a Firefox view misses
its frozen budget, and then bisect `a6e1838`..`872f613` (the last tree with
`legacy-scan`) in headed Firefox. `legacy-scan` has since been removed (ADR 0007),
and the judge baseline is now the production renderer.

### C — reduce the lag-scan cost (realized as the watched-lag kernel)

Gate (plan §5): `Lag comparisons reduced >50%; weighted median ≥25%; hard
views ≥2×; no case >5% slower`. Kill: `Any false attracting result or wrong
primitive period; unresolved rate +>0.1 percentage point`.

The plan's PR 4 shipped the checkpoint schedule behind a flag. The default
that closes C is the watched-lag triggered scan of
[ADR 0006](../decisions/0006-watched-lag-default-classifier.md), accepted
2026-10-15. Paired against the previous default (legacy scan, conjugate
mirroring off):

- **Hard views ≥2×: pass.** Every release-gate case clears 2× in both
  browsers: Chrome 1.67×–16.45× (the only case under 2× is
  `mi-fallback-ambiguous-boundary`, a fallback case, not a declared hard
  view; hard-known 4.02×–11.05×), Firefox 4.68×–26.06×.
- **No case >5% slower: pass.** Zero regression flags under the plan §9 rule
  (paired median > max(5%, 20 ms) with a BCa interval excluding zero) across
  13 cases × 2 browsers.
- **Weighted median ≥25%: pass.** No weighted aggregate was declared before
  the release data, so this record uses equal case weights and says so. The
  median per-case reduction in stable time (1 − candidate/legacy) is 88.1%
  (Chrome) and 93.3% (Firefox) over the nine release-gate cases, and 79.2% /
  90.9% over all thirteen cases. Over the release-gate cases the result does
  not depend on the weights: the smallest reduction there is 40.1%
  (ambiguous boundary, Chrome), so every weighted median is at least that.
- **Lag comparisons >50%: pass.** 94.5%–97.0% fewer on every case that scans,
  95.6% over the corpus, counted at the shipping raster against a replica
  checked pixel for pixel against the production kernel
  ([evidence](../../evidence/phase-2/2026-10-16-5bbc3da-lag-comparisons/summary.md)).
- **Kill condition: clean.** The kernel is bit-identical to the reference
  scan on the frozen corpus (status, period, multiplier), so it adds no false
  attracting result, no wrong period, and no unresolved pixel. (Measured 2026-10-15;
  since 2026-10-17 the analytic period-3 and period-4 classes differ by
  design, ADR 0010 and ADR 0013, every changed pixel dd-adjudicated.)

### D — period policy and product language

Gate (plan §5): `Higher-period verified hits display without raising the
quality barrier; no guarantee ambiguity`. **Pass.** The policy is
test-pinned (`period-policy.test.ts`: raising it cannot change outcomes,
`maxIterations`, or thresholds), the quality copy is driven by it
(`view-state.test.ts`, browser scenario `explains evidence terms and exposes
bounded quality profiles`), and the release runs present those frames in both
browsers. The product-language review of the final copy is part of the owner
approval below.

## Latency budgets (approved 2026-10-16)

Plan §9 freezes the coarse and stable budgets after the clean target-hardware
baseline. Proposed from the release Stage A warm medians of the default
kernel (21 per case per browser), with roughly 1.3× headroom over the worst
browser:

| Budget (warm median, both browsers)                                              | Proposed   | Worst measured (case, browser)      |
| -------------------------------------------------------------------------------- | ---------- | ----------------------------------- |
| Coarse frame, every corpus case                                                  | ≤ 100 ms   | 67 ms (period-2 bulb, Chrome)       |
| Stable frame, Easy                                                               | ≤ 250 ms   | 177 ms (default full set, Chrome)   |
| Stable frame, Hard known (user-facing hard-view budget, Detailed where declared) | ≤ 600 ms   | 470 ms (rabbit boundary, Chrome)    |
| Stable frame, Fallback and Scale                                                 | ≤ 1,500 ms | 1,010 ms (weak attraction, Firefox) |

These figures are from the 2026-10-16 session. The 2026-10-20 session on the
shipping build missed the Easy budget in Chrome (292.6 ms on the default view;
see [Confirming release session (2026-10-20)](#confirming-release-session-2026-10-20)).
The 2026-11-29 session on `eb231de` meets every budget in both browsers; the
default view measures 195.6 ms in Chrome
(see [Confirming release session (2026-11-29)](#confirming-release-session-2026-11-29)).

The budgets were measured with conjugate mirroring on. On the mirror-free
build, the paired run's mirror-off arm projected the default view at 238.4 ms
(Chrome) and 173 ms (Firefox) against 250 ms.

### Confirming release session (2026-10-20)

The release session on `d3d0490` (branded Chrome 155.0.8059.84 and Firefox
158.0, headed, 24 warm pairs per case, AC power, balanced profile;
[evidence](../../evidence/phase-2/2026-10-20-d3d0490-release/summary.md))
measured the budgets on the shipping build. **Every budget passes in both
browsers except one: Chrome `mi-easy-default-full`, stable 292.6 ms against
250 ms (Not met).** Firefox measures 198 ms on the same view. The other Chrome
Easy views are 124.3, 188.2 and 164.4 ms; the worst Hard-known median is
499.0 ms (rabbit boundary, against 600 ms) and the worst Fallback and Scale
median is 764.5 ms (budget exhaustion, against 1,500 ms) in Chrome; Firefox's
worst Hard-known is 327.0 ms and its worst Fallback is 938.5 ms (budget
exhaustion). Every coarse median is at most 79.8 ms against 100 ms.

Diagnosis (directional paired runs on 2026-10-20 in the bundled browsers; not
committed evidence):

- The mirror-free build `47f07b5` already runs the default view at about 275 ms
  in Chrome today. The 238 ms projection of 2026-10-16 did not hold; the
  Chrome and kernel versions changed since.
- The analytic period-3 work adds 6-9% to that view in Chrome, and the
  period-3 plus period-4 work about 27% in Firefox.
- In Firefox the period-3 gates also cost about 10% on `mi-easy-exterior-heavy`,
  above the 5% limit of ADR 0010, which was measured in Node only.

**Owner decision (2026-10-20): optimize the analytic paths' cost on the views
they mostly refuse, adopt 8 bands per worker, re-measure, then decide the
budget.** The "Phase 2 performance closed" approval below stays blank until
then. The open work is PHASE2-TODO item 0, "Easy default view in Chrome".

2026-10-20 (later): the analytic-path optimization landed (commits `fe68c59`,
`ab73117`, `af4522b`; [evidence](../../evidence/phase-2/2026-10-20-ab73117-analytic-cost/summary.md));
the headed release re-measure is pending, and the approval below stays blank.

2026-10-21: owner decision, ADR 0010's 5% limit is measured in the browsers
(cold tile workers, both engines) and Node is a diagnostic. First run on
`f97dd6a`: pass, default view +1.3% (Firefox) and −2.4% (Chromium) against the
same build without the analytic call
([evidence](../../evidence/phase-2/2026-10-21-f97dd6a-browser-overhead-gate/summary.md)).

Other results of the session:

- **Bands per worker:** 8 adopted (commit `b642fd6`): paired wins of 6-8% on
  three Chrome views and one Firefox view, no significant loss, zero
  parity mismatches. 16 rejected: losses on `mi-easy-exterior-heavy` in both
  engines and on two Chrome views.
- **Hook overhead:** within 5% in both browsers; pooled plain/hook 1.002
  [0.986, 1.011] in Chrome and 0.993 [0.970, 1.014] in Firefox (312 pairs
  each). Parity: 0 hash mismatches in either browser. Three Firefox stalls
  recovered on retry. Ring retention 9,246 bytes (Chrome) and 9,465 bytes
  (Firefox) after 32 recolors, against the 65,536-byte limit.
- **Memory (`MI-PERF-006`):** see "What this record does not establish".
- **Period 3 and 4 in the browsers:** the session ran on the build with both
  analytic classes and showed 0 hash mismatches between the hook and plain
  arms.

Single samples exceed the medians (weak attraction peaks at 1.63 s in
Firefox); the budgets are on medians, as the plan's paired evidence is.

### Confirming release session (2026-11-29)

The headed re-measure owed by the 2026-10-20 decision ran on `eb231de`
(`main` after PR #51) in branded Chrome 158.0.8127.88 (flatpak, over CDP) and
Firefox 161.0 (over WebDriver BiDi), headed, 22 warm pairs per case, AC
power, balanced profile, session unlocked, kept awake by
`kde-inhibit --screenSaver --power`; 1-min load 1.07 at the start, with
Steam, one Firefox window and a mail client idle in the background
([evidence](../../evidence/phase-2/2026-11-29-eb231de-release/summary.md)).
**Every budget passes in both browsers.** The runner reported "all release
gates passed".

- **Chrome `mi-easy-default-full`:** stable 195.6 ms against 250 ms (was
  292.6 ms on 2026-10-20); coarse 52.7 ms. Firefox: 143.5 ms.
- **Worst stable medians per class:** Easy 195.6 ms (Chrome default view) and
  170.0 ms (Firefox main cardioid); Hard known 433.0 ms (Chrome rabbit
  boundary) and 266.5 ms (Firefox `mi-hard-supplied-126x`), against 600 ms;
  Fallback and Scale 667.3 ms (Chrome) and 840.5 ms (Firefox), both budget
  exhaustion, against 1,500 ms. Every coarse median is at most 79.5 ms against
  100 ms.
- **Hook overhead:** pooled plain/hook 0.987 [0.966, 1.012] in Chrome and
  1.015 [0.996, 1.035] in Firefox (286 pairs each), within 5%.
- **Parity and stalls:** 0 hash mismatches and 0 stalls in either browser.
- **Interactions:** 0 provenance violations in the cancel, inflight-replay,
  recolor and semantic-cache distributions in either browser; cancel
  acknowledgement median 11.2 ms (Chrome) and 1.0 ms (Firefox).
- **Ring retention:** 9,244 bytes (Chrome) and 8,890 bytes (Firefox) after 32
  recolors, against 65,536 bytes.
- **Memory (`MI-PERF-006`, informational):** Chrome retained after the stable
  frame 24.7 MiB (`mi-easy-default-full`); Firefox not measured (no API over
  WebDriver BiDi), as before.

The analytic-path overhead gate (ADR 0010) runs in the bundled engines, which
are unchanged (`@playwright/test` 1.64.1), and no gated kernel function has
changed since `f97dd6a`, so it is not due.

With this session the open performance work is done. The owner approved
"Phase 2 performance closed" on 2026-11-29.

## Conditional workstream dispositions

Each conditional workstream gets an accept/reject disposition here, as the
exit criteria require. "Not adopted in Phase 2" is a reject for this phase
with a stated reopening condition; the evidence and gate quotes are in
[WORKSTREAM-DISPOSITIONS.md](WORKSTREAM-DISPOSITIONS.md) and
[STAGE-A-GATE-ANALYSIS.md](STAGE-A-GATE-ANALYSIS.md). The frozen budgets above
are met without any of them, except the Chrome default view recorded in the
[2026-10-20 session](#confirming-release-session-2026-10-20); that shortfall
is being closed by optimizing the analytic paths (owner decision 2026-10-20),
not by any of these workstreams.

| WS                                  | Proposed disposition                                                               | Rationale and reopening condition                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| ----------------------------------- | ---------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| E — dynamic microbands              | **Not adopted in Phase 2**                                                         | Never attempted. The skew gate fires, but N comes first and is killed below; hard views now finish in 0.2–1.0 s, so a ≥10% band-balance gain is tens of milliseconds. Reopen if a declared view misses its frozen budget and its band imbalance explains the miss.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| F — period-12 core and shards       | **Not adopted as performance work; product feature candidate** (owner, 2026-10-16) | The reopening gate did not fire: matched-budget detection showed no checkpoint-only or legacy-only detection on any stratum, and the measured seeding gains came from adjacent-pixel and session seeds (G), not a generated catalog. Belongs to a product (atlas) phase. The owner considers the generated catalog worth building as a product feature if its interior components are displayed the way the existing catalog markers are (labelled, selectable centres with period and address); that is product scope, not a Phase 2 performance gate. Shipped with PHASE2-TODO item 7 (ADR 0014).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| G — catalog/session/adjacent Newton | **Not adopted in Phase 2**                                                         | Strong directional PoC evidence, but its start condition was a hard-view budget shortfall, which no longer exists. Reopen on a budget miss the current kernel cannot close.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| H — p3/p4 algebraic                 | **Adopted as Phase 2 work** (owner, 2026-10-16; not a performance-closeout gate)   | Exploratory spike (Node, scalar classifier, 256×160, directional): the period-3 multiplier has a closed form, λ = 4(c+2) ± 4i·c·√(4c+7), and the period-4 multipliers solve a cubic. A gated prototype agreed with production on every p3/p4 pixel of the corpus (0 contradictions over 532,480 pixels), was 5–37× cheaper per hit pixel, and ran the four hard views 1.4–2.0× faster. It turned 24,839 production-unresolved pixels into confirmed period-3/4 interior (half of the 6,000,000× basilica-rim view). Caveats: the p4 cusp error bound is heuristic, fallback overhead on the far exterior was 3–8% against a 5% limit, and two corpus rationales are wrong. Owner decision 2026-10-16: adopt period 3 now and period 4 after a rigorous bound, as Phase 2 work ([spike record](WORKSTREAM-H-SPIKE-2026-10-16.md), [PHASE2-TODO](PHASE2-TODO.md)).                                                                                                                                                                                                                                                              |
| I — Wasm SIMD                       | **Not adopted in Phase 2** (ADR 0005 conditions stand)                             | The stable algorithm is now fixed (ADR 0006), which satisfies ADR 0005's ordering, but no budget shortfall motivates it. Reopen with a scalar-Wasm capability measurement against a budget miss.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| J — rigorous subdivision            | **Research track, not release-gated**                                              | Unchanged (plan §11/§12).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| K — worker pool sizing              | **Reject: keep the 4-worker cap**                                                  | The declared target has 4 physical cores; >4-worker gains measured 0.58×–0.985× wall across runs, below the ≥20% bar and run-sensitive, with no easy-view or memory evidence. Reopen only if a ≥8-physical-core target class is declared.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| L — trap-radius early accept        | **Research track, not release-gated**                                              | Unchanged (plan §12/L); acceptance argument is numerical, not certified.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| M — conjugate mirroring             | **Removed (owner decision, 2026-10-16; ADR 0008)**                                 | Release run ([evidence](../../evidence/phase-2/2026-10-15-9e70551-conjugate-mirror/summary.md), 21 warm pairs per case, production kernel): on the one real-axis-symmetric easy case (`mi-easy-default-full`) the classifier ratio is **1.39×** [1.33×, 1.50×] in Chrome and **1.24×** [1.02×, 1.25×] in Firefox, below the gate's ≥1.6× (wall 1.26× / 1.08×). Symmetric hard views reach 1.61×–2.12× classifier. Parity is exact (0 hash mismatches), and no case trips the regression cap; the one interval below 1 (13×, Firefox, 0.89×) is on a view mirroring does not touch, within the ~1.3 chance exclusions expected over 26 intervals. None of the plan's reject conditions fired (no oracle-visible mismatches, the default view crosses the axis, small merge surface). The measured time includes the four-worker tiled pass, so the 2.0× single-thread ceiling (1.99× in Node) is not reached. The owner decided removal on 2026-10-16: "Considering its limited scope of applicability I do not think that the added complexity is worth it." See [ADR 0008](../decisions/0008-remove-conjugate-mirroring.md). |
| N — cost-weighted static banding    | **Kill**                                                                           | Its kill criterion fired: the coarse-pass cost signal mispredicts stable cost on the interior-heavy easy class (r = 0.29), and equal-cost banding worsened that view's skew 1.21 → 1.59. Evidence retained in `poc/performance/browser/results/coarse-cost.json`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| O — cross-profile carryover         | **Not adopted in Phase 2**                                                         | No measurement exists. Reopen with a paired profile-upgrade measurement of the carriable pixel share.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |

## Document agreement

| View           | Where it now agrees                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| -------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Mathematics    | [PERFORMANCE-MATHEMATICS.md](../PERFORMANCE-MATHEMATICS.md) and [ADR 0006](../decisions/0006-watched-lag-default-classifier.md) describe the default kernel's acceptance argument (same-or-later acceptance than the reference scan, one verifier).                                                                                                                                                                                                                                                         |
| Requirements   | [REQUIREMENTS.md](REQUIREMENTS.md) Phase 2 matrix carries the closeout states below.                                                                                                                                                                                                                                                                                                                                                                                                                        |
| ADRs           | ADR 0006 accepted (2026-10-15); ADR 0005 (Wasm SIMD) conditions unchanged and cited by the dispositions. ADR 0004 (catalog) carries amendments for ADR 0011 and ADR 0014, which ship workstream F as a product feature ([ADR 0011](../decisions/0011-catalog-schema-v2-and-stable-ids.md), [ADR 0014](../decisions/0014-generated-catalog-core.md)). See [Post-assessment notes (2026-10-17)](#post-assessment-notes-2026-10-17).                                                                           |
| Implementation | [PERFORMANCE-PLAN.md](../PERFORMANCE-PLAN.md) status table and Stage A section; [UNIFIED-KERNEL-2026-10-11.md](UNIFIED-KERNEL-2026-10-11.md).                                                                                                                                                                                                                                                                                                                                                               |
| Generator      | The catalog generators changed after this assessment: `tools/generate_catalog.py` was rewritten for schema v2 ([ADR 0011](../decisions/0011-catalog-schema-v2-and-stable-ids.md)) and workstream F shipped as the generated period ≤12 core ([ADR 0014](../decisions/0014-generated-catalog-core.md)); `npm run check` verifies the curated catalog and fixtures, and `npm run catalog:core:verify` regenerates and cross-checks the core (see [Post-assessment notes](#post-assessment-notes-2026-10-17)). |
| Evidence       | Every run cited here has `environment.json`, raw observations, a summary, and a verified `manifest.sha256` under `evidence/phase-2/`.                                                                                                                                                                                                                                                                                                                                                                       |
| SysML          | [MandelbrotInteriority.sysml](../../model/MandelbrotInteriority.sysml) now carries `MI-PERF-001`…`008`, their satisfaction allocations (trace recorder, cycle verifier, tile pool, evidence harness), and `MI-VER-PERF-001`…`005`; the UI–worker port carries the acknowledgment and quiescence items. No SysML v2 parser is pinned in this repository, so parser conformance is not claimed (model README validation step 4).                                                                              |

## Post-assessment notes (2026-10-17)

**2026-10-17 (catalog schema v2, ADR 0011).** The curated catalog moved to schema v2 (`catalog/components.v2.json`): the same eleven components, labels and focus order; centres moved ≤ 2.1·10⁻¹⁵ to the correctly rounded refined values; ids became ray-derived (`mi-p<p>-<a>-<b>`) and every v1 id is a permanent alias, so v1 share links resolve unchanged.
`tools/generate_catalog.py` was rewritten (residuals, method, provenance, Lavaurs pairing) and `tools/generate_colorized_golden.ts` added; `npm run check` regenerates and verifies both.
ADR 0004 carries an amendment (scope unchanged).
The `MI-PERF-003` state is unchanged (**Pass (proposed)**); its evidence cell now cites ADR 0011 and `tests/unit/catalog/`.
This note does not change any assessed state.

**2026-10-17 (generated catalog core, ADR 0014; PHASE2-TODO item 7).**
Workstream F shipped as a product feature, as the 2026-10-16 disposition allowed: a 4,016-entry catalog of exact period 1 to 12 (`catalog/core.v1.bin`, 136,560 bytes), regenerated byte for byte, independently cross-checked, and loaded in a worker without blocking rendering.
The `MI-PERF-003` and `MI-PERF-008` requirement text was rewritten to describe what shipped (owner decision 2026-10-18), and their states are unchanged (**Pass (proposed)**); the evidence cells cite ADR 0012 and ADR 0014.
F is still not a performance gate: this note changes no latency budget or performance state.

## Findings from the release runs

- **Fixed: quiescence could reset the next job.** A cancelled render's
  `quiesce()` waited on the pool's current drain, which could already belong
  to the next render; past the 250 ms drain deadline it reset the pool under
  that job, which then never completed. Fixed with a regression test
  (`25035db`). It could only trigger on a cancel racing a new stable pass;
  completed samples in the runs above are unaffected.
- **Headed-browser stalls.** Headed Firefox occasionally produced no stable
  frame for minutes, in both the old and the new build; a locked or
  occluded session stops frame callbacks. The runners now refuse to start on
  a locked session and retry a stalled sample once in a fresh context,
  recorded per sample.
- **Harness bias, corrected.** A first build-to-build check ran the new build
  first in every repetition and flagged it 3–13% slower in headed Chrome;
  with the order alternated the builds are indistinguishable (0.98×–1.10×,
  no flags; [evidence](../../evidence/phase-2/2026-10-16-9e70551-build-check-alternating/summary.md)).
  The biased record is kept and marked superseded.
- **Deep-view first frame (product follow-up, re-diagnosed 2026-10-16).** On
  the 6,000,000× basilica rim much of the screen shows the unresolved texture.
  The first reading blamed the coarse frame's ≤256-iteration budget. The
  [coarse-budget study](COARSE-BUDGET-STUDY-2026-10-16.md) shows otherwise:
  the coarse pass already resolves every sampled pixel there that the stable
  pass resolves, and the unresolved left half is period-4 interior with |λ| within
  5e-6 of 1 that the stable pass also leaves unresolved
  ([H spike, side finding 1](WORKSTREAM-H-SPIKE-2026-10-16.md#side-findings)).
  The fix is H's analytic period-4 path, not a deeper coarse budget. A real
  coarse-budget gap exists at the 2,500× Feigenbaum view (20.2% of resolvable
  pixels unresolved at 256, 4.8% at 512); it is recorded in PHASE2-TODO.

- **Release session harness.** One command, `npm run evidence:release`,
  now produces the release evidence: budgets, hook overhead, hook/plain
  parity, and the interaction distributions, from one render of each corpus
  view per arm. Its acceptance session (headed branded Chrome and Firefox,
  21 warm pairs per case,
  [evidence](../../evidence/phase-2/2026-10-16-8b9d091-release/summary.md))
  took 18 minutes and passed every gate. Every budget passed in both
  browsers. There were 0 hash mismatches and 0 provenance violations, and the
  hook overhead was within 5% in both browsers. One Firefox stall recovered on
  retry. 25 of the 26 stable medians are within ±20% of the 2026-10-15
  Stage A candidate medians. The exception is Firefox
  `mi-fallback-budget-exhaustion`, at 398 ms against 616 ms (0.65×). That
  difference, 218 ms, exceeds the earlier sample's 161 ms MAD. The earlier
  Firefox half ran with Steam in the background (its run note), and this case
  was the one sample in this session that stalled and was retried, so the gap
  is recorded rather than explained. The interaction medians are within the
  MADs of the 2026-10-15 operational run.

  The session rotated arm order over an odd number of warm repetitions, which
  favors the hook arm slightly; recomputed on position-balanced pairs the
  pooled plain/hook ratios are 0.994 [0.979, 1.007] (Chrome) and 0.984
  [0.958, 1.003] (Firefox), still within 5%. The harness now balances arm
  positions.

## What this record does not establish

- Memory high-water (`MI-PERF-006`) is bounded by design (a single-entry
  semantic store and per-band buffers sized by the raster). It was measured
  in the 2026-10-20 release session only in Chrome: 24.3 MiB retained after
  the stable frame (`mi-easy-default-full`), 2.6 MiB main-thread JS heap
  (a lower bound). Firefox over WebDriver BiDi exposes no memory API, so it is
  unmeasured; per the owner decision of 2026-10-18 the requirement passes on
  the Chrome figure and a manual `about:memory` reading is the reopen path.
  The retained figure is a post-render snapshot, not the peak during
  computation.
- The plan's 2% always-on budget needs an instrumented build against a
  recorder-free build; both overhead arms here contain the always-on ring.
  The ring's direct cost is measured instead (recorder microbenchmark and
  retention), as the overhead summaries record.
- Equality of the default kernel with the reference scan was established on
  the frozen corpus and in targeted adversarial runs, not proved (ADR 0006).
  The reference scan was removed 2026-10-16 (ADR 0007); bit-level equality was
  guarded by the golden kernel fixture (`fixtures/kernel-golden.v1.json`),
  generated while the reference still existed. Since 9c1471e the fixture was
  regenerated for the analytic period-3 pixels (ADR 0010, 2026-10-17; 19,216
  golden-raster pixels, 1,074 status changes, each dd-adjudicated in the
  [adjudication evidence](../../evidence/phase-2/2026-10-17-9c1471e-period-three-adjudication/summary.md)),
  and since cf414cc for the analytic period-4 pixels (ADR 0013, 2026-10-17;
  12,435 golden-raster pixels, 8,614 status changes, each dd-adjudicated in
  the [period-4 adjudication evidence](../../evidence/phase-2/2026-10-17-cf414cc-period-four-adjudication/summary.md)),
  so it now guards the post-ADR-0013 kernel, and equality with the reference
  scan holds only outside the analytic period-3 and period-4 pixels.

## Approval

| Decision                                                                | Owner response                                                                                                                                                                                  |
| ----------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Latency budgets as proposed                                             | Approved 2026-10-16 ("Latency is met with the changes that have been made"); 2026-10-20: the Chrome Easy default view is not met on the shipping build (see the session note)                   |
| Conditional dispositions as proposed (M decided separately)             | Approved 2026-10-16 for E, G, I, J, K, L, N, O ("approve the other eight dispositions"); F recast as a product feature candidate; H adopted after its spike (p3 now, p4 after a rigorous bound) |
| Workstream M: conjugate mirroring                                       | Decided 2026-10-16: remove ("Considering its limited scope of applicability I do not think that the added complexity is worth it"); ADR 0008                                                    |
| Opt-in diagnostics: counters mode moved out of the ≤5% budget (A above) | Approved 2026-10-16: counters offline only, implemented                                                                                                                                         |
| Workstream B recorded as not met in Firefox, superseded for users by C  | Approved 2026-10-16 ("Go with option 1 and record it"); follow-up dormant unless a Firefox budget is missed                                                                                     |
| Phase 2 performance closed                                              | Approved 2026-11-29 ("Performance: approved"), on the [2026-11-29 release session](#confirming-release-session-2026-11-29)                                                                      |
| Phase 2 closed                                                          | Closed 2026-12-04 ("I want to close Phase 2 and the testing to support that has been completed"); see the [Phase 2 closeout disposition](#phase-2-closeout-disposition)                         |

## Phase 2 closeout disposition

The owner closed Phase 2 on 2026-12-04. This record assesses the performance
part of the phase; the other
[Phase 2 — core atlas](../PLAN.md#phase-2--core-atlas) items are tracked in the
[Phase 2 TODO](PHASE2-TODO.md), whose items 1 to 8 are done, and their
requirements are in [REQUIREMENTS.md](REQUIREMENTS.md#phase-2-ux-requirements).

| Part of Phase 2                                 | Readiness  | Disposition                                                                                                                                                                                                                      |
| ----------------------------------------------- | ---------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Performance (plan item "optimize the renderer") | **Closed** | Owner approval 2026-11-29 on the [2026-11-29 release session](#confirming-release-session-2026-11-29): every latency budget is met in both browsers on `eb231de`. `MI-PERF-001`…`008` are final.                                 |
| Core atlas (the other six plan items)           | **Closed** | PHASE2-TODO items 1 to 8 are done. `MI-UX-018`…`021` are Pass; `MI-UX-018`, `019` and `020` pass on the automated accessibility evidence without a screen-reader session (owner decision 2026-11-29), as the Phase 1 record did. |

The closing baseline is `main` at `6af87a1`. No source file has changed since
the release session's commit `eb231de`; the commits after it are evidence,
documents and ignore rules. On 2026-12-04 `6af87a1` was rechecked in a cloud
container: formatting, lint, strict TypeScript, the catalog and fixture checks,
the unit suite (992 tests in 107 files) and the production build pass.
The browser suite passes in the container's Chromium 158 (97 scenarios; the
pinned engine is 156); Firefox was not run there.
That recheck is a regression check and is not release evidence; the release
evidence is the headed session on the target laptop.

Closing the phase leaves these recorded, none of them blocking:

- **Screenshot baselines.** `MI-VER-UX-006` stays **Implemented**: the
  colorized-buffer goldens gate the build, and the owner's review of the
  container screenshot baselines, which are advisory and cannot fail the build
  ([fixtures/README.md](../../fixtures/README.md#advisory-screenshots)), is not
  recorded. The owner closed the phase with that review outstanding.
- **Analytic-path overhead rerun.** It is a standing step before a release
  that follows a change to the named kernel functions or a browser engine
  upgrade (ADR 0010, amendment of 2026-10-21). Neither has occurred since the
  last pass on `f97dd6a`, so no rerun is due
  ([PHASE2-TODO item 0](PHASE2-TODO.md#0-worth-doing-now)).
- **Workstream B** is not met in Firefox and is superseded for users by C
  (owner decision 2026-10-16), so the first exit criterion above stays
  **Partial**.
- **Screen-reader checks** were not run in Phase 2.
- The limits in
  [What this record does not establish](#what-this-record-does-not-establish)
  stand.

Changes after the close are refinements and do not move the closing baseline.
The first, from the owner's review of the screenshot baselines on 2026-12-04:
catalog markers are one fixed size and the component-sized ring is removed,
which leaves the `catalog-overlay` and `selected-marker` baselines stale until
they are rewritten in the pinned container. The evidence shot now captures the
whole card, so `selected-marker-evidence` is stale too. Under forced colours
the marker glyph no longer turns into a solid square, so its period shape stays
readable
([fixtures/README.md](../../fixtures/README.md#advisory-screenshots)).

The second, the same day, is a cleanup pass with no change to classified or
colorized output (the golden fixtures pass unchanged): it removes duplicated
work in the multiplier colorizer and in recolors of a cached frame, an unused
classifier allocation per stable band, dead helpers and stale configuration
entries. It does not touch the three functions that trigger the analytic-path
overhead rerun, so none is due.

Phase 3 remains research only
([proof program](PHASE-3-PROOF-PROGRAM.md)); closing Phase 2 opens no Phase 3
product work and leaves the `6,000,000×` ceiling unchanged.
