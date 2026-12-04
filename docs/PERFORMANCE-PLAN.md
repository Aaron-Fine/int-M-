# Phase 2 performance implementation status

This is the implementation roadmap for the
[performance improvement plan](plans/int-m-performance-plan.html) (the governing
document; sections below refer to its numbered sections). It mirrors the plan's
delivery sequence (§11) and records the **current status of every item** with
evidence links. It is a status document, not a marketing document:

- The default classifier is the watched-lag triggered scan
  ([ADR 0006](decisions/0006-watched-lag-default-classifier.md), accepted
  2026-10-15 on the release-protocol Stage A run in both branded browsers);
  `legacy-scan` was the reference mode until it was removed 2026-10-16 (ADR 0007). Phase 2 closure is recorded in
  [PHASE-2-CLOSEOUT.md](verification/PHASE-2-CLOSEOUT.md) (performance
  approved 2026-11-29; Phase 2 closed 2026-12-04).
- Evidence lives in two tiers. **Release-comparable** evidence is the frozen
  corpus protocol of [PERFORMANCE-CORPUS.md](verification/PERFORMANCE-CORPUS.md)
  run on target hardware in stable branded Chrome and Firefox.
  **Directional** evidence is the PoC harness under `poc/performance/`
  (Node/V8) and `poc/performance/browser/` (headless Chromium via Playwright);
  every PoC artifact is labeled directional in the artifact itself.
- Ship gates are quoted verbatim from plan §5. Paraphrases are mistakes.

## Status at a glance

| Sequence item (plan §11)                                       | Workstream        | Status                                                                                                                                                                                                                                                     | Evidence                                                                                                                          |
| -------------------------------------------------------------- | ----------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| Step 0 — PoC harness                                           | —                 | **Landed**                                                                                                                                                                                                                                                 | [poc/performance/](../poc/performance/README.md)                                                                                  |
| PR 1 — Corpus, timing, bounded observability                   | A                 | **Landed** (2026-10-15): provenance, compute identity, worker/band timing, and two-event cancellation are wired end to end; the A gate waits on the release-browser operational suite                                                                      | tools/benchmark/, PERFORMANCE-CORPUS.md, render trace ring                                                                        |
| PR 2 — Allocation-free scalar kernel                           | B                 | **Landed**; release B gate passes in Chrome, **not met in Firefox, superseded for users by C** (owner decision 2026-10-16; the reference-kernel comparison regresses there; [closeout](verification/PHASE-2-CLOSEOUT.md#b--allocation-free-scalar-kernel)) | [b-gate evidence](../evidence/phase-2/2026-10-15-9e70551-b-gate/summary.md)                                                       |
| PR 3 — Common verifier and semantic oracle                     | C (part)          | **Landed**                                                                                                                                                                                                                                                 | src/domain/verifier.ts, verifier/adjudication tests                                                                               |
| PR 4 — Checkpoint candidates                                   | C                 | **Landed**; the flag and module were removed 2026-10-16 (ADR 0007); the workstream C gate closed on the watched-lag default ([closeout](verification/PHASE-2-CLOSEOUT.md#c--reduce-the-lag-scan-cost-realized-as-the-watched-lag-kernel))                  | pr4 bench (directional; module removed, ADR 0007), [first Stage A run](../evidence/phase-2/2026-09-02-6f49f19/summary.md)         |
| PR 5 — Period policy buckets and product language              | D                 | **Landed**; gate passes ([closeout](verification/PHASE-2-CLOSEOUT.md#d--period-policy-and-product-language))                                                                                                                                               | src/domain/period-policy.ts, policy tests                                                                                         |
| Stage A — target-hardware baseline and gate runs               | A/B/C/D           | **Release protocol complete** (branded Chrome 155 and Firefox 157, headed, target laptop, 21 warm pairs, BCa)                                                                                                                                              | [evidence/phase-2/2026-10-11-59926c5-watched-lag-release/](../evidence/phase-2/2026-10-11-59926c5-watched-lag-release/summary.md) |
| Conditional PRs M, O, N, E, G, F, H, I, K (+ renderer details) | M/O/N/E/G/F/H/I/K | Final dispositions (owner-approved 2026-10-16; M removed, ADR 0008; F a product candidate; H adopted after its spike) in the [closeout](verification/PHASE-2-CLOSEOUT.md#conditional-workstream-dispositions)                                              | poc/performance/results/, poc/performance/browser/results/                                                                        |
| Research tracks — rigorous subdivision (J), trap-radius (L)    | J/L               | Open-ended; L has PoC oracle-gate evidence (below)                                                                                                                                                                                                         | poc/performance/src/kernels/trap.ts and results                                                                                   |

## Recovery audit update (2026-09-02)

The recovered branch is internally healthy but is not release-cleared. The
full repository check passes (formatting, strict lint, all TypeScript
projects, generated-data checks, 357 unit tests, and the production build).
The browser suite passes 31 tests in Chromium and Firefox with one
Firefox-only recovery test skipped and no failures. These checks support
continued development on the triggered-scan default (ADR 0006); they do not
replace the release benchmark protocol.

The audit confirms the following status:

- **Checkpoint is the leading candidate.** Directional Node evidence shows
  97% fewer lag comparisons and 7.02–14.83× wall-clock speedups. The first
  full-application screening run shows 3.66–16.88× on Chromium release-gate
  cases and 6.00–27.31× on Firefox, with no median-level regression-cap
  breach. PR 4 nevertheless reports more allocation churn than its legacy
  comparator, so PR 2's “allocation-free scalar” description must not be
  generalized to the checkpoint path. The default must not flip until
  release-protocol and semantic gates close.
- **PR 2 improves allocation behavior, not enough speed to close B.** The
  measured scalar speedup is 0.3% on the hard anchor and 5.0% on the full-set
  slice; a dedicated pre/post browser B-gate run is still required.
- **Browser semantics are deterministic but not fully adjudicated.** Eight of
  13 Stage A cases have repeatable RGBA hash differences in both engines.
  Existing oracle and differential evidence makes additional verified
  checkpoint detections the likely cause, but the browser artifacts do not
  carry per-pixel status, period, or unresolved counts and therefore cannot
  prove the unresolved-rate cap or independently adjudicate every changed
  pixel.
- **The observability model exists but its integration is incomplete.** The
  trace ring can represent source, origin compute, worker wall, band
  imbalance, and child quiescence, but the production worker protocol and
  application do not propagate those values. Frames consequently default to
  `computed`, and cancellation records omit child quiescence. Component tests
  exercise manually supplied metadata, not this end-to-end path.
- **The evidence harnesses need consolidation before release runs.** The
  Stage A, B-gate, renderer-path, and overhead runners duplicate orchestration
  and statistics in large scripts. A superseded renderer baseline run and
  repaired overhead-runner defects demonstrate why shared, fixture-tested
  evidence primitives are required before the final runs.
- **Raw evidence remains useful and currently inexpensive.** Tracked JSON is
  about 12 MiB but more than 432,000 lines. Keep existing artifacts intact;
  apply the prospective compression/off-repository thresholds in the
  [Phase 2 evidence contract](../evidence/phase-2/README.md) to new runs.

Requirements trace for all of the above is
[MI-PERF-001…008](verification/REQUIREMENTS.md#phase-2-performance-requirements).

## Delivered: Steps 0–5 of the delivery sequence

### Step 0 — Proof-of-concept harness (landed)

The self-contained harness at [poc/performance/](../poc/performance/README.md)
implements the plan §5 PoC scope: the control kernel (faithful legacy port),
the checkpoint/trigger/staggered schedules, DE period guessing,
neighbor-informed lag ordering, bounded exhaustion extension,
adjacent-pixel transplantation, trap-radius early accept, packed
status+period output, and deterministic 16×16 raster grids — all adjudicated
by a double-double oracle with a zero false-attracting / zero
wrong-primitive-period gate. The browser companion
([poc/performance/browser/](../poc/performance/browser/README.md)) measures
pool sizing, zero-copy transfer, the yield mechanism, band order,
conjugate-mirroring savings, and coarse-pass cost-estimate quality.

Key committed directional results (see the PoC README for the full verdicts and
caveats; artifact of record is
[poc/performance/results/summary.json](../poc/performance/results/summary.json)
plus `run-manifest.json`, harness revision `poc-harness-1.0.0`, corpus seed
5065040, 228 points):

- The checkpoint schedule is the only A/B schedule member with no detection
  blind spot at PoC profiles (unresolved-rate delta 0 or better vs control at
  every profile, exhaustion on and off) while cutting lag comparisons ~61× vs
  control at the detailed profile (29,565 vs 1,800,798 comparisons; unresolved
  rate 8.77% both).
- The trigger's §4 step gate structurally cannot fire on settled p ≥ 2 cycles:
  with the exhaustion scan off it detects nothing there (unresolved +21.05
  percentage points vs control), which is why PR 4 built on the checkpoint
  schedule.
- Transplantation and trap pass the oracle gate with large savings where they
  fire; both keep their conditional/research standing (below).

### PR 1 — Corpus, timing, and bounded observability (workstream A; landed)

- Frozen corpus v1: [tools/benchmark/corpus.v1.json](../tools/benchmark/corpus.v1.json)
  with validator (`validate-corpus.ts`, CI-run), environment capture
  (`capture-environment.mjs`), and SHA-256 manifest tooling (`manifest.mjs`).
  Case IDs, viewports, classes, and stratum coverage are specified in
  [PERFORMANCE-CORPUS.md](verification/PERFORMANCE-CORPUS.md).
- Bounded always-on render trace schema and ring:
  [src/ui/worker-timing-marks.ts](../src/ui/worker-timing-marks.ts)
  (capacity 32 request summaries; the model can express the intended rule that
  non-performed compute fields are absent, never zero or copied, on
  cached/replayed/recolored frames).
- Evidence contract: [evidence/phase-2/README.md](../evidence/phase-2/README.md)
  defines the normative run directory layout.

Workstream A gate (plan §5, quoted): `Reproducible runs in stable Chrome and Firefox; cache/replay/cancel sources distinguishable`. The corpus and evidence
tooling are landed, and the production observability path is complete as of
2026-10-15 (the completion plan below, steps 1–6): every `FrameMessage`
carries a required provenance set where the delivery is made, and the
application maps it to the ring through the single `frameDelivery` adapter. The first Stage A run exists
([2026-09-02-6f49f19](../evidence/phase-2/2026-09-02-6f49f19/summary.md),
screening protocol, automation-bundled engines — directional), and the
release-protocol runs on stable branded browsers (including the
cache/replay/cancel suite, out of scope for the first pass) remain.

#### Observability integration completion plan

**Status (2026-10-15): implemented.** Steps 1–5 are in
`src/worker/protocol.ts` (`FrameProvenance`, `cancel-ack`/`cancelled`),
`src/worker/runtime.ts` (monotonic `computeId`, source set per delivery
branch, quiescence after `Renderer.quiesce`), `src/worker/tile-pool.ts`
(`quiesce`: child drain, pool reset at the deadline), and
`src/ui/worker-timing-marks.ts` (bounded cancelling set, `frameDelivery`).
Every delivery colorizes in this architecture, so `colorizeMs` is recorded
on every source; classification timing (`classifyMs`, `workerWallMs`, band
fields) only on computed frames. Step 6 tests: `tests/unit/worker/runtime.test.ts`
(provenance per path, ack-then-quiescence), `tests/unit/worker/tile-pool.test.ts`
(quiescence waits for every child), `src/ui/worker-timing-marks.test.ts`
(lifecycle, bounds, invariants, adapter), and the browser test
`render traces carry delivery provenance and two-event cancellation timing`
(both engines). The release-browser distributions and the overhead pair come from
`npm run evidence:release` (`tools/benchmark/run-release.ts`).

The plan as written:

Treat provenance as part of the worker protocol, not as a UI inference. The
implementation sequence is:

1. **Give semantic work an identity at its origin.** Allocate a monotonically
   increasing `computeId` when `RenderWorkerRuntime` starts a new semantic
   render. Store it with the active render and with each semantic-cache entry;
   rebinding an in-flight render or serving a completed cached frame retains
   the originating ID. `requestId` continues to identify UI intent and must
   never be reused as `computeId`.
2. **Make delivery provenance explicit and exhaustive.** Add a required
   `source` and optional `originComputeId` to frame protocol metadata. Set the
   source at the branch that actually produced the delivery: `computed` for a
   fresh renderer callback, `inflight-replay` for the retained frame of an
   active matching computation, `semantic-cache` for a completed semantic
   cache hit, and `recolor` only for a recolor path (a view-only change or a
   period-isolation change, which never enters the semantic cache key). Do not
   let the recorder silently infer `computed`; an absent or impossible source is
   a protocol/test failure.
3. **Report performed work rather than infer it from source.** Capture
   `workerWallMs` from semantic-compute start through frame assembly for fresh
   computed frames. Derive `maxBandElapsedMs` and `imbalanceRatio`
   (`max / mean`, with the zero/empty case absent) from the same band timing
   snapshot. Carry `colorizeMs` whenever colorization actually ran, including
   a cache delivery if the current architecture recolors it. Non-performed
   compute fields are absent, never copied from the originating computation
   and never encoded as zero.
4. **Model cancellation as two events.** Record the main-thread cancellation
   request time once. Emit/observe an acknowledgment when cancellation is
   accepted and a separate quiesced event only after the renderer promise and
   all nested workers have stopped or the pool has been reset. Record
   `cancelAckMs` and `childQuiescenceMs` from the same main-thread clock;
   duplicate, late, and superseded events must be idempotent and attributed to
   the original request.
5. **Connect the UI without timing-domain leakage.** `presentFrame` passes the
   protocol's provenance and worker metrics unchanged while measuring only
   `requestToPresentMs` on the main thread. Centralize the protocol-to-trace
   mapping in one adapter so application code and benchmark hooks cannot
   assign different semantics.
6. **Test paths, invariants, and cost.** Add runtime tests for fresh compute,
   completed cache, active replay, and view-only recolor; application-level
   tests proving the emitted trace source and origin ID; nested-worker tests
   proving quiescence follows acknowledgment; and invariant tests proving
   non-computed fields are absent. Then run the always-on/diagnostic overhead
   harness with the actual flags, ≥21 paired repetitions and BCa intervals.

Acceptance for PR 1 is therefore stricter than “the ring type exists”:

- every production frame has a correct, non-defaulted source;
- reused semantic work has a stable `originComputeId` and fresh work has one
  `computeId` shared by its frames;
- worker wall/band fields appear only for performed compute, while colorize
  timing reflects actual execution;
- cancellation produces both acknowledgment and child-quiescence timing; and
- an end-to-end cache/replay/recolor/cancel suite passes in both release
  browsers without breaching the §8 overhead or retention budgets.

### PR 2 — Allocation-free scalar kernel (workstream B; landed, speed gate open)

`src/domain/orbit.ts` classifies into preallocated records with no per-pixel
heap objects (scalar core, preallocated band channels); the PR exposed and
fixed a real V8 phi-boxing allocation defect in the kernel (documented in
orbit.ts and the PoC README). Committed directional evidence
([poc/performance/results/pr2/pr2-microbench.json](../poc/performance/results/pr2/pr2-microbench.json),
labeled directional):

- Allocation: 0 objects per pixel by construction and a measured churn bound
  of 0 bytes/pixel on the hard 609× anchor slice (vs 512 B/px for the
  pre-PR2 pipeline shape; 0–1 scavenges per pass vs 4–8).
- Variance: classify-time MAD tightens on both measured slices (e.g. 14.416 →
  12.448 ms on the hard anchor; 7.143 → 3.456 ms on the full-set slice),
  directionally supporting the plan's claim that allocation removal
  strengthens the paired-interval gates.
- Wall-clock medians sit at parity to somewhat behind the allocating
  comparator in Node/V8 (1280.389 → 1276.921 ms hard anchor; 411.727 →
  391.180 ms full-set).

Workstream B gate (plan §5, quoted): `≥10% classifier or ≥8% end-to-end improvement in both browsers; semantic parity`. The allocation and variance
parts of the B deliverable are directionally supported; the **speed gate is
open**: no committed artifact reaches either threshold in Node (best case
−5.0% on the full-set slice; the initial run measured the hard anchor +5.2%
behind), and the current Stage A paired arms both run the post-PR-2 kernel,
so the gate needs dedicated browser evidence ([gate
analysis](verification/STAGE-A-GATE-ANALYSIS.md)).

The B gate is dispositioned (see the
[closeout](verification/PHASE-2-CLOSEOUT.md#b--allocation-free-scalar-kernel)).
Re-running it needs `run-b-gate.mjs` from `0e960ea`; the retired runner and
`view-chain.mjs` are gone from the tree. `npm run evidence:release --compare
baseline=dist:<dir>` cannot drive it: the `a6e1838` build has no `?view=`,
`?perf=1` or `__miRenderTrace`, so the harness stops with "arm baseline
reported no viewport". `--compare` is for builds that carry the current URL
contract.

### PR 3 — Common verifier and semantic oracle (landed)

[src/domain/verifier.ts](../src/domain/verifier.ts) freezes acceptance as
versioned policy (revision `src-verifier-1.0.0`): finite-value refusal,
scale-aware closure, three-way proper-divisor reduction, attraction margin.
Verdict codes, thresholds, and the mathematics are specified in
[PERFORMANCE-MATHEMATICS.md](PERFORMANCE-MATHEMATICS.md). The lag scan and the
analytic fast paths migrated to verifier-gated acceptance; every
legacy-vs-verifier divergence is adjudicated by the double-double oracle
(`tests/unit/domain/orbit-oracle-adjudication.test.ts`).

### PR 4 — Checkpoint candidates (workstream C; history: removed 2026-10-16, ADR 0007)

`src/domain/checkpoint.ts` (removed; revision
`src-checkpoint-1.0.0`) ports the PoC's `poc-checkpoint-1.0.1` schedule:
power-of-two interval doubling capped at the systematic ceiling, doubling
rejection re-arm against the same retained state, the oracle-matched
rejected-candidate budget (64), interval-exhaustion rolls evaluated
independently of the proposal branch, and the default-on verifier-gated
exhaustion scan. It is reachable through the versioned
`OrbitOptions.classifierMode` (`'legacy-scan'` default | `'checkpoint'` |
`'differential'`) while it existed; differential mode ran both kernels per pixel.
The modes and the checkpoint module were removed 2026-10-16 (ADR 0007).

Committed directional evidence
([poc/performance/results/pr4/pr4-bench.json](../poc/performance/results/pr4/pr4-bench.json),
labeled directional; balanced profile, 1024² raster slices, 15 timed passes):

- Lag comparisons reduced 97.0% per case (workstream C gate direction: >50%).
- Hard-view wall speedups 14.83× (126× anchor: 9852.78 → 664.389 ms median)
  and 11.60× (609× anchor: 3244.231 → 279.606 ms); full-set slice 7.02×.
  No case is slower.
- Differential counts: zero period disagreements on every slice; unresolved
  never worse than legacy (e.g. 94,494 → 80,514 unresolved pixels on the 126×
  anchor); |λ|-bit disagreements counted honestly (different proposal phases
  legitimately round differently; the dd-oracle test adjudicates the class).
- Matched-budget detection on the seeded corpus shows no checkpoint-only or
  legacy-only detections and negative median delay on the hard-anchor stratum
  (the schedule detects earlier), with `gateSummary.allDirectionalGatesPass: true`.

Workstream C gate (plan §5, quoted): `Lag comparisons reduced >50%; weighted median ≥25%; hard views ≥2×; no case >5% slower`. Kill condition: `Any false attracting result or wrong primitive period; unresolved rate +>0.1 percentage point`. The first Stage A run
([gate analysis](verification/STAGE-A-GATE-ANALYSIS.md)) measures every
release-gate case ≥2× in both automation-bundled engines (3.66×–16.88×
Chromium, 6.00×–27.31× Firefox) with zero median-level regression flags —
directional-pass-pending, not a gate decision; the comparison-reduction and
weighted-median percentages remain Node-only, and **the release-comparable
gate decision waits on the release-protocol Stage A runs**. Update
(2026-10-15): the gate closed on the watched-lag default rather than on this
schedule; see the [closeout](verification/PHASE-2-CLOSEOUT.md).

### PR 5 — Period policy buckets and product language (workstream D; landed)

[src/domain/period-policy.ts](../src/domain/period-policy.ts) (revision
`period-policy-1.0.0`) separates `systematicMaxPeriod` (Quick 16 / Balanced 32
/ Detailed 64 within 256/512/1024 iterations) from `opportunisticMaxPeriod`,
stamps the §4 `evidenceSource` vocabulary on rich results (the lag scan maps
honestly to `fallback`; `checkpoint`/`catalog`/`chart`/`algebraic` are
reserved for PR 4+ sources), and drives the user-facing quality copy. The
initial derivation keeps the opportunistic ceiling equal to the systematic
one — the PoC opportunistic bucket (DE-guess mode, ceiling 96) recovered zero
detections above the systematic caps at ~1.03× cost on this corpus — and the
policy is test-pinned so raising it cannot alter classification outcomes,
`maxIterations`, or acceptance thresholds (plan invariant 8).

Workstream D gate (plan §5, quoted): `Higher-period verified hits display without raising the quality barrier; no guarantee ambiguity`.

## Stage A — target-hardware baseline and gate runs (release protocol complete)

Stage A is the benchmark-contract execution of plan §9 on the declared target
laptop class: production bundle, stable branded Chrome and Firefox, frozen
corpus v1, repetition counts and BCa paired intervals per the protocol,
artifacts under `evidence/phase-2/<date>-<commit>/` per the
[evidence contract](../evidence/phase-2/README.md). The **first run is
complete and committed**
([evidence/phase-2/2026-09-02-6f49f19/](../evidence/phase-2/2026-09-02-6f49f19/summary.md)):
screening protocol (9 paired repetitions), automation-bundled headless
Chromium and Firefox, production bundle, full frozen corpus at the shipping
raster, with the paired semantic comparison. It is the directional baseline
record for the absolute latency budgets, and the per-gate evidence analysis
lives in [STAGE-A-GATE-ANALYSIS.md](verification/STAGE-A-GATE-ANALYSIS.md).
The **release-protocol run** followed
([evidence/phase-2/2026-10-11-59926c5-watched-lag-release/](../evidence/phase-2/2026-10-11-59926c5-watched-lag-release/summary.md)):
branded Chrome 155 (2026-10-11) and Firefox 157 (2026-10-15), headed, on the
target laptop, 21 warm pairs per case with 95% BCa paired intervals, the
previous default against the watched-lag default. The decisions below are
recorded in [PHASE-2-CLOSEOUT.md](verification/PHASE-2-CLOSEOUT.md).
Release sessions now run as one command, `npm run evidence:release`
(`tools/benchmark/run-release.ts`). It renders each corpus view once per arm and
takes the budgets, hook overhead, parity, and interaction distributions from
that one session. Old-build or query-toggle arms run only with `--compare`.
The first such session took 18 minutes on the target laptop
([evidence/phase-2/2026-10-16-8b9d091-release/](../evidence/phase-2/2026-10-16-8b9d091-release/summary.md)).

Stage A decisions that nothing else may preempt:

1. The workstream B speed gate (≥10% classifier or ≥8% end-to-end, both
   browsers).
2. The workstream C gate percentages above, at release-comparable repetition
   counts, plus the matched-budget detection analysis on the stratified
   holdouts (plan §4).
3. (Resolved by ADR 0006 and ADR 0007.) Whether the `classifierMode` default may flip away from `legacy-scan`
   (plan §9 semantic-change rules; unresolved-rate increase ≤0.1 percentage
   point unless oracle-supported).
   Proposed flip to the watched-lag `triggered-scan`:
   [ADR 0006](decisions/0006-watched-lag-default-classifier.md) (bit-identical
   to legacy on the corpus). Release protocol passed in both branded
   browsers; the ADR is accepted (2026-10-15).
4. The frozen absolute coarse/stable latency budgets and the declared
   user-facing hard-view budget (plan §9, program-level success): approved in
   the [closeout](verification/PHASE-2-CLOSEOUT.md#latency-budgets-approved-2026-10-16).

## Conditional workstreams — current evidence state

Each conditional needs a recorded accept/reject disposition (with retained
evidence) before Phase 2 closes; none blocks closure. Gates are quoted
verbatim from plan §5. "PoC evidence" is directional by definition. The
per-workstream disposition records — disposition, cited evidence, and the
exact next evidence need — live in
[WORKSTREAM-DISPOSITIONS.md](verification/WORKSTREAM-DISPOSITIONS.md), with
the per-gate evidence analysis (workstreams B, C, D, K, E, N, M, L) in
[STAGE-A-GATE-ANALYSIS.md](verification/STAGE-A-GATE-ANALYSIS.md).

| WS                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           | Deliverable (short)                                  | Current status and evidence                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| M                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | Conjugate symmetry mirroring                         | **Removed 2026-10-16** (owner decision, [ADR 0008](decisions/0008-remove-conjugate-mirroring.md)). Release run classifier ratio on the default view was 1.39× Chrome and 1.24× Firefox, below the ≥1.6× gate.                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| O                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | Cross-profile semantic carryover                     | Not started; no PoC measurement. Disposition in [WORKSTREAM-DISPOSITIONS.md](verification/WORKSTREAM-DISPOSITIONS.md).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| N                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | Cost-weighted static banding                         | **Recommend kill-or-scope-limit** (see [WORKSTREAM-DISPOSITIONS.md](verification/WORKSTREAM-DISPOSITIONS.md)). Browser PoC directional ([coarse-cost.json](../poc/performance/browser/results/coarse-cost.json)): the skew gate fires on all three measured views (1.21/1.89/3.30), equal-cost banding helps the hard views (1.89→1.08, 3.30→2.09) but **worsens the interior-heavy easy view 1.21→1.59** with weak estimate-vs-actual correlation (r = 0.29) — the plan's kill criterion directionally fired on that view class.                                                                                                                                               |
| E                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | Dynamic microbands (+ zero-copy, yields, band order) | Microbands not attempted. Renderer-path details have directional browser measurements: zero-copy transfer 0.2 ms vs 26.8 ms copy roundtrip at 1024×640 ([zero-copy-transfer.json](../poc/performance/browser/results/zero-copy-transfer.json)); MessageChannel yields remove the ~4 ms nested-timer clamp ([yield-ab.json](../poc/performance/browser/results/yield-ab.json)); band-order control behaves as specified ([band-order.json](../poc/performance/browser/results/band-order.json)). N is attempted before E whenever E's skew gate fires.                                                                                                                           |
| G                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | Catalog/session/adjacent-pixel Newton candidates     | Not started as a PR. PoC directional evidence is strong on raster-coherent content ([summary.json](../poc/performance/results/summary.json) grids; PoC README "PR 4 design inputs"): transplantation chains 255/255 hits at 0.004× checkpoint comparisons on coherent grids and improves weak-attraction detection; the multiplier-map guard refused 100% of attempts on the coarse anchor-2 grid with zero wrong results.                                                                                                                                                                                                                                                      |
| F                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | Reproducible period-12 core and runtime shards       | **Deferred by default** per plan rev 3/4 (workstream F disposition) and [ADR 0004](decisions/0004-catalog-disposition.md). The reopening gate does **not** fire on current evidence: matched-budget detection (checkpoint kernel, removed 2026-10-16 per ADR 0007) shows zero checkpoint-only and zero legacy-only detections on every stratum ([pr4-bench.json](../poc/performance/results/pr4/pr4-bench.json)), and the measured seeding gains come from adjacent-pixel/session seeds (G's independent sources), not from a generated catalog ([WORKSTREAM-DISPOSITIONS.md](verification/WORKSTREAM-DISPOSITIONS.md)).                                                        |
| **Period 3 landed** ([ADR 0010](decisions/0010-analytic-period-three.md), 2026-10-16): closed form λ = 4(c+2) ± 4ic√(4c+7) with a derived binary64 allowance ([PERFORMANCE-MATHEMATICS §11](PERFORMANCE-MATHEMATICS.md#11-period-3-closed-form-workstream-h-adr-0010)), tried once per pixel at the first scanning iteration behind the component-box gate. Node evidence: every changed golden-raster pixel dd-adjudicated ([adjudication](../evidence/phase-2/2026-10-17-9c1471e-period-three-adjudication/summary.md)); fallback overhead within 5% ([overhead](../evidence/phase-2/2026-10-17-1bffe34-period-three-overhead/summary.md)). Browser release run pending (owner). **Period 4 landed** ([ADR 0013](decisions/0013-analytic-period-four.md), 2026-10-17): the cycle-product cubic, accepted only through a certified root enclosure with a proved binary64 budget ([PERFORMANCE-MATHEMATICS §12](PERFORMANCE-MATHEMATICS.md#12-period-4-cubic-with-a-certified-root-workstream-h-adr-0013)), tried at the same iteration behind its own boxes. Node evidence: every changed golden-raster pixel and the 6,000,000× view at 1024×640 dd-adjudicated ([adjudication](../evidence/phase-2/2026-10-17-cf414cc-period-four-adjudication/summary.md)); fallback overhead within 5% in both passes and the hard-view gain ([overhead](../evidence/phase-2/2026-10-17-cf414cc-period-four-overhead/summary.md)). Browser release run pending (owner). |
| I                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | Wasm SIMD backend                                    | Not started. Conditions and the scalar-Wasm stepping-stone gate are recorded in [ADR 0005](decisions/0005-conditional-wasm-simd-backend.md); direction accepted, work not begun.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| K                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | Worker pool sizing                                   | **Hold for the declared ≥8-core target class** (see [WORKSTREAM-DISPOSITIONS.md](verification/WORKSTREAM-DISPOSITIONS.md)). Browser PoC directional ([pool-sizing.json](../poc/performance/browser/results/pool-sizing.json)): on the 8-core test machine the 126× hard case improves from the 4-worker cap to 0.840× median wall at 8 workers (0.892× at 6) — below the ≥20% bar — and earlier committed runs measured 0.985×/0.864× and 0.69×/0.58× ([PoC browser README](../poc/performance/browser/README.md)): the >4-worker verdict is run-sensitive, one browser. Gate needs ≥20% on a ≥8-core class in both browsers, plus the easy <3% and memory checks (unmeasured). |

Ship gates, quoted from plan §5: M — `≥1.6× classifier on real-axis-symmetric easy cases in both browsers with semantic parity under the tolerance policy; no corpus case beyond the normative regression cap`. O — `Paired profile-upgrade stable time ≤1.25× the unresolved-pixel share of a full recompute on corpus cases; carried pixels preserved exactly; any revision mismatch forces a full recompute`. N — `Attempted before E whenever E's skew gate (baseline slowest/mean elapsed >1.2) fires. Ships if hard paired median/p90 ≥10% better with easy <3% slower — E's bar at lower complexity. If N meets the bar, E is killed with retained evidence`. E — `Only if baseline slowest/mean elapsed >1.2; hard paired median/p90 ≥10% better with adequate samples; easy <3% slower`. G — `≥90% eligible attempts converge in ≤3 corrections; failures <3% overhead; targeted ≥20%, weighted ≥10%; transplant hit rate and wasted-attempt overhead reported per view`. F — `Evidence gate first: C and the Newton PoC must quantify seed value that checkpoint detection alone cannot provide. If attempted: counts, residuals, divisor exclusions and conjugate closure verified independently`. H — `Targeted ≥15% or weighted ≥5%; fallback ≤5%; zero incorrect results`. I — `Classifier ≥1.5× and end-to-end ≥1.25× in both browsers; no hard case >10% slower`. K —
`Hard-view wall-clock ≥20% better on a ≥8-core target class in both browsers; easy views <3% slower; memory within the versioned budget`.

## Research tracks (never release-gated into this phase)

- **J — Rigorous subdivision.** Not started. Gate (quoted): `Only certified enclosures may skip stable per-pixel work`; kill condition: `Never ship corner/edge agreement as stable proof`.
- **Further mathematical optimizations.** The [proof DAG](verification/LEAN-PROOF-DAG.md#prospective-performance-mathematics) records J2 certified tile reuse and V2 verifier prefix reuse as open contracts, and P4 higher-order parameter series as partial: all-order algebra, exact truncation, recursive finite-order disk budgets, finite outward-table consumers, Horner/coefficient/truncation composition, scalar primitive contracts, and retained generation error propagation are checked. An executable unbounded-integer dyadic reference has proved generation/Horner decoding correspondence and primitive residual bounds. Real integer anchors/seeds have exact retained generation; the 42-bit fractional-grid minus-one generator/evaluator has a total `1/1000000` certificate through iterate sixteen on the decoded radius-1/256 disk. Actual binary64/TypeScript refinement and measured integration remain open. The [Phase 3 program](verification/PHASE-3-PROOF-PROGRAM.md#optional-performance-math-packets) defines their numerical and benchmark gates. Alternate charts and additional closed forms need a measured hot-loop use before implementation. These investigations do not change the Stage A release gate or the `legacy-scan` default.
- **L — Trap-radius early accept.** Research-only standing unchanged (plan
  §12/L). The PoC kernel passed the oracle kill gate on the PoC corpus and
  grids — zero false attracting, zero wrong primitive periods — with large
  savings where it fires (0.047× checkpoint iterations on the weak-attraction
  grid at the detailed profile; `summary.json` grids) and zero overhead where
  it does not. The acceptance argument is numerical (linear-regime disk plus
  the unchanged verifier), not a certified enclosure, so the track remains
  open-ended research. Gate (quoted): `Oracle-validated: zero false attracting results across the corpus; measurable iteration savings on weak-attraction strata`.

## Honesty rules for this document

1. Directional numbers are never promoted to release evidence by rephrasing;
   the tier labels above travel with the numbers.
2. A workstream is "landed" when its code, tests, and frozen revisions are in
   the repository — not when its ship gate is met. Gate decisions are Stage A
   decisions.
3. Every number above is quoted from a committed artifact at the linked path;
   if the artifact changes, this document changes with it.
