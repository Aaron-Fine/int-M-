# Mandelbrot Interiority

An interactive atlas of the Mandelbrot set's interior.

Most Mandelbrot viewers emphasize escape-time coloring and ever-deeper zooms. This project takes a deliberately different path: bounded navigation, mathematically meaningful interior coloring, honest uncertainty, and a catalog of hyperbolic components.

The first release will focus on:

- multiplier coordinates inside detected attracting components;
- intrinsic stability, using the per-iterate exponent `κ = -log|λ| / p`;
- period as a secondary structural view;
- a precise inspector that separates the computed outcome from the evidence supporting it;
- a reproducibly generated and independently cross-checked [catalog](catalog/README.md) with internal and angled addresses; and
- smooth interaction with rendering and numerical work kept off the main UI thread.

Significant Curves, Sharkovsky-order overlays, perturbation rendering, and renormalization coordinates remain research extensions. The architecture will preserve room for them without making the first release carry their complexity.

## Exploring the atlas

The **Field Guide** starts at Chapter 1, **What is a cycle?** Chapter buttons, **Previous** and **Next step** keep the current location and zoom. Select a named example to zoom to its center. In Chapter 2, compare the three period-three centers. Select the Rabbit, Corabbit or Airplane and use **Highlight address branch** to show centers sharing its angled internal address prefix. The count includes the selected center and all matching records through the chosen period, even outside the viewport. It measures catalog entries independently of area. Address steps need not be direct attachments.

On desktop, **Explore** focuses the map. Single-click to inspect a point and double-click to zoom to it in Pan mode outside the guided comparison. **Back** restores the previous map position and its selection after a pan, zoom, reset or catalog jump. The last 40 views stay in memory until reload. A burst of wheel events counts as one zoom.

| When                             | Keyboard action                                                                                                             |
| -------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| Anywhere in the explorer         | Ctrl or Command + K opens Find. Use ↓ and ↑ to browse matches and Enter to jump.                                            |
| Map or catalog marker focused    | F opens Find, E opens evidence, L opens the legend, Z zooms to the selection and Backspace goes back.                       |
| Map focused                      | Arrows pan, + and − zoom, Enter inspects the center and 0 resets.                                                           |
| In a comparison                  | With the map focused, A or B chooses the point to move in the guide. In Atlas and Laboratory it assigns the selected point. |
| Atlas sample slider focused      | Arrow keys move the cursor. Enter inspects the sample. A or B assigns it directly.                                          |
| Workspace button focused         | Left and right arrows switch workspaces.                                                                                    |
| Find, evidence or legend focused | Escape clears a search first or returns focus to the map.                                                                   |

Switch workspaces without resetting the viewport or selection. In Atlas and Laboratory, drag **A** or **B** on the map, or tap a marker and then its destination. Escape cancels placement. With a marker focused, use the arrow keys to move one pixel or Shift + arrows to move ten. Use **Point options** to move an offscreen marker, swap points or restore the example. Catalog centers covered by a handle remain available in the catalog panel.

- **Atlas** shows normalized stability along a line. Use the menu beside **Stability cross-section** to follow the real axis, connect A and B or draw a line on the map. A connected line follows the points as you move them. Click the curve to inspect a sample, or use the slider and **Inspect sample**. The horizontal axis measures progress along the line. A worker independently classifies 385 equally spaced points at the selected quality. Gaps separate periods and non-attracting outcomes. Narrow features between samples can be missed.
- **Laboratory** compares the pins. Switch between iterations and complete returns. Marks show local linear predictions after whole cycles, and dashes show the exponential trend. For the initial pair, both multipliers have magnitude ½. After two iterations the period-one point retains approximately 25% of a small displacement and the period-two point retains 50%. This does not predict individual intermediate steps or transients of the critical orbit.
- **Which point attracts faster?** brings both plots together in the guide. Click the map to move B while A stays fixed. The default cross-section follows A and B. Click along it to inspect a sample without moving either endpoint. On a fixed real-axis or drawn section, selecting a sample moves the active point. Choose A to move it instead. The selected point stays active until you switch. Dragging either marker also selects it. The comparison above the curves follows the clock you choose. If a zoom leaves a pin offscreen, **Show both points** fits the pair without changing either pin. **Reset example** restores both points, their connecting line, the overview and the iteration clock.

**Reading the plots.** Higher stability means faster attraction. A height of 30% means a tiny displacement shrinks by 30% per iteration on average. The deviation chart shows the fraction left, so lower is faster at the same time. Select a gap to see whether the orbit escaped, is at a known neutral boundary or exceeded the search budget. Missing estimates do not mean zero stability.

**Component lens.** The rings measure the fraction left after one full return. Rim fractions measure turns per return. At a satellite attachment with reduced angle p/q the direction first repeats after q returns, so the satellite period is q times the parent period. For a period-8 parent, 1/4 (90°) leads to period 32 and 1/8 (45°) leads to period 64.

The stability scale maps 1 − exp(−κ) from blue through teal to pale gold. Dark navy bands indicate escape, and a gray checker marks unresolved samples. The map and key share the same ramp. **Copy link** keeps the existing v1 view query and adds an optional `#study/<mode>/<chapter>/<pins>/<cut>` fragment for nondefault workspaces. Modes and chapters use zero-based indices. Each pair contains four comma-separated real and imaginary coordinates. When changed, the clock and sample position append `/<iterations-or-returns>/<sample-index>` to the fragment. A final `/fixed` preserves a fixed line when its endpoints happen to coincide with the pins. Older links use iterations and sample 96 of indices 0 through 384. Branch highlighting and map history are temporary.

## Design principles

- **Interiority first.** The inside of the set is the subject, not empty space behind an escape-time image.
- **Bounded on purpose.** The useful zoom range is a product constraint to be measured, documented, and tested.
- **Meaning before decoration.** Colors represent declared mathematical quantities and always have a legend.
- **Evidence is explicit.** `attracting-cycle`, `escaped`, and `unresolved` are outcomes; CPU, GPU, analytic, and catalog checks are evidence.
- **Canonical parameters stay canonical.** Coordinate systems are chart layers around the Mandelbrot parameter `c`, never replacements for it.
- **Measure before adding machinery.** Phase 0 selected Worker CPU; WebGPU and perturbation have explicit reconsideration gates rather than speculative production implementations.
- **Reproducible data.** The catalog is generated by this project and independently cross-checked ([catalog/README.md](catalog/README.md)), rather than copied from an externally published database.

## Technical direction

The initial implementation is a Vite-based, strict TypeScript application with vanilla DOM/CSS. Orbit classification, palette mapping, and raster production run in a worker behind a renderer-neutral protocol; the main thread handles interaction, accessibility, and presentation. Phase 0 selected the Worker CPU renderer and a `6,000,000×` supported product ceiling. Direct WebGPU is deferred until it is enabled by default in stable Firefox across every supported desktop platform and it passes the numerical and fallback gates in [ADR 0002](docs/decisions/0002-phase-0-renderer-zoom-and-gpu-gate.md). Production perturbation remains a separately gated research extension.

The orbit engine will consume canonical complex parameters. Pixel-to-parameter and other coordinate conversions will live at an isolated chart boundary, leaving a clean seam for later experiments with multiplier, Böttcher, or straightening coordinates.

See [the project plan](docs/PLAN.md), [the research notes](docs/RESEARCH.md), [the implementation guide](docs/IMPLEMENTATION.md), [the Phase 0/1 closeout evidence](docs/verification/PHASE-0-1-CLOSEOUT.md), [the Phase 2 closeout](docs/verification/PHASE-2-CLOSEOUT.md), and [the SysML v2 system model](model/README.md).

## Run locally

Node.js 24 and npm 12 (12.1.0 or later) are required (`engines` in `package.json`). `.nvmrc` pins Node.js 24.21.0 LTS, which CI uses with npm 12.1.0.

```sh
npm ci
npm run dev
```

Run `npm run check` before submitting a pull request. It checks formatting, linting, strict TypeScript, the independently generated component catalog, unit tests, and the production build.

## Status

As of 2026-12-04:

- **Phases 0 and 1 are closed** ([closeout evidence](docs/verification/PHASE-0-1-CLOSEOUT.md)).
- **The Phase 2 core atlas is delivered:** progressive worker CPU rendering, bounded pan and zoom through `6,000,000×`, stability/multiplier/period views, an evidence-aware inspector, shareable versioned links, and a 4,016-entry catalog of exact period 1 to 12 with a list, find field and bounded markers.
- **Explorer refinements since then:** the period legend ranks the periods of the view by area and outlines one on hover or focus (a press isolates it); the multiplier view draws internal-coordinate contours; the inspector shows the dynamical plane of the inspected point and a component lens whose p/q ticks zoom to that child component; a nesting trail above the image spells the view's angled internal address; and catalog markers are small outlines of one size.
- **Phase 2 is closed** (2026-12-04). The owner approved its performance part on 2026-11-29: the headed release session meets every latency budget in both browsers. The disposition, and the two items carried past the close (the review of the advisory screenshot baselines and the standing pre-release overhead rerun), are in the [Phase 2 closeout](docs/verification/PHASE-2-CLOSEOUT.md#phase-2-closeout-disposition).
- **Phase 3 is research only.** Perturbation backend and verifier pilots exist under `poc/` and are checked against independent interval oracles; no renderer imports them, the product-need gate is open, and the zoom ceiling is unchanged ([proof program](docs/verification/PHASE-3-PROOF-PROGRAM.md), [ADR 0015](docs/decisions/0015-verifier-closure-tolerance-and-zoom-bound.md)).

Direct WebGPU and perturbation are intentionally deferred rather than missing Phase 0 work.

Application code and documentation are licensed under GPL-3.0-only. Independently generated catalog data and numerical fixtures are dedicated to the public domain under CC0-1.0. External catalog data will not be imported without an explicit compatible data license.
