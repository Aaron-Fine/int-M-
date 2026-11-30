# Release evidence session

Label: release. release protocol (plan §9): branded stable browser, headed, declared target hardware, ≥21 warm pairs, BCa paired intervals

Scope: engines chromium, firefox; cases all 13; reps 23 (1 cold + 22 warm); arms hook, plain; skipped passes none.

## chromium — budgets

| Case                            | Class      | coarse median (ms) | coarse budget (ms) | stable median (ms) | stable budget (ms) | verdict (coarse / stable) |
| ------------------------------- | ---------- | ------------------ | ------------------ | ------------------ | ------------------ | ------------------------- |
| mi-easy-default-full            | Easy       | 52.65              | 100                | 195.60             | 250                | pass / pass               |
| mi-easy-exterior-heavy          | Easy       | 45.15              | 100                | 99.60              | 250                | pass / pass               |
| mi-easy-main-cardioid           | Easy       | 79.50              | 100                | 189.45             | 250                | pass / pass               |
| mi-easy-period2-bulb            | Easy       | 78.15              | 100                | 172.45             | 250                | pass / pass               |
| mi-hard-rabbit-boundary         | Hard known | 69.50              | 100                | 433.00             | 600                | pass / pass               |
| mi-hard-supplied-126x           | Hard known | 64.60              | 100                | 349.80             | 600                | pass / pass               |
| mi-hard-supplied-609x           | Hard known | 61.40              | 100                | 263.40             | 600                | pass / pass               |
| mi-hard-supplied-13x            | Hard known | 63.70              | 100                | 339.75             | 600                | pass / pass               |
| mi-fallback-unknown-high-period | Fallback   | 59.60              | 100                | 548.05             | 1500               | pass / pass               |
| mi-fallback-weak-attraction     | Fallback   | 74.80              | 100                | 233.30             | 1500               | pass / pass               |
| mi-fallback-ambiguous-boundary  | Fallback   | 52.40              | 100                | 263.40             | 1500               | pass / pass               |
| mi-fallback-budget-exhaustion   | Fallback   | 60.20              | 100                | 667.25             | 1500               | pass / pass               |
| mi-scale-6mx-basilica-rim       | Scale      | 78.70              | 100                | 252.05             | 1500               | pass / pass               |

Honesty note: `requestToPresentMs` ends at the next presentation opportunity; it is not proof of paint.

## chromium — hook overhead

| Case                            | pairs | plain/hook ratio | interval       |
| ------------------------------- | ----- | ---------------- | -------------- |
| pooled (gated)                  | 286   | 0.987            | [0.966, 1.012] |
| mi-easy-default-full            | 22    | 1.032            | [0.958, 1.093] |
| mi-easy-exterior-heavy          | 22    | 0.991            | [0.942, 1.032] |
| mi-easy-main-cardioid           | 22    | 0.953            | [0.881, 1.065] |
| mi-easy-period2-bulb            | 22    | 0.970            | [0.896, 1.080] |
| mi-hard-rabbit-boundary         | 22    | 0.992            | [0.939, 1.051] |
| mi-hard-supplied-126x           | 22    | 0.982            | [0.939, 1.014] |
| mi-hard-supplied-609x           | 22    | 0.971            | [0.940, 1.049] |
| mi-hard-supplied-13x            | 22    | 0.946            | [0.916, 1.019] |
| mi-fallback-unknown-high-period | 22    | 0.981            | [0.941, 1.030] |
| mi-fallback-weak-attraction     | 22    | 1.024            | [0.919, 1.115] |
| mi-fallback-ambiguous-boundary  | 22    | 0.998            | [0.952, 1.038] |
| mi-fallback-budget-exhaustion   | 22    | 1.012            | [0.963, 1.058] |
| mi-scale-6mx-basilica-rim       | 22    | 1.007            | [0.912, 1.070] |

Ring retention: 9244 bytes measured after 32 recolors (limit 65536).

## chromium — parity and stalls

| Case                            | hash mismatches (hook/plain) | stalls |
| ------------------------------- | ---------------------------- | ------ |
| mi-easy-default-full            | 0                            | 0      |
| mi-easy-exterior-heavy          | 0                            | 0      |
| mi-easy-main-cardioid           | 0                            | 0      |
| mi-easy-period2-bulb            | 0                            | 0      |
| mi-hard-rabbit-boundary         | 0                            | 0      |
| mi-hard-supplied-126x           | 0                            | 0      |
| mi-hard-supplied-609x           | 0                            | 0      |
| mi-hard-supplied-13x            | 0                            | 0      |
| mi-fallback-unknown-high-period | 0                            | 0      |
| mi-fallback-weak-attraction     | 0                            | 0      |
| mi-fallback-ambiguous-boundary  | 0                            | 0      |
| mi-fallback-budget-exhaustion   | 0                            | 0      |
| mi-scale-6mx-basilica-rim       | 0                            | 0      |

## chromium — interactions

| Distribution    | Metric                               | n   | median (MAD)      | p95      | min / max          | provenance violations | raced |
| --------------- | ------------------------------------ | --- | ----------------- | -------- | ------------------ | --------------------- | ----- |
| cancel          | cancelAckMs                          | 50  | 11.2 ms (3.7 ms)  | 18.2 ms  | 1.7 ms / 18.4 ms   | 0                     | 16    |
| cancel          | childQuiescenceMs                    | 50  | 11.2 ms (3.8 ms)  | 18.2 ms  | 1.8 ms / 18.4 ms   | 0                     | 16    |
| inflight-replay | requestToPresentMs (replayed coarse) | 50  | 40.8 ms (5.7 ms)  | 137.0 ms | 24.2 ms / 144.0 ms | 0                     | 0     |
| recolor         | requestToPresentMs                   | 50  | 39.2 ms (14.5 ms) | 77.5 ms  | 20.4 ms / 106.3 ms | 0                     | 0     |
| recolor         | colorizeMs                           | 50  | 28.0 ms (8.6 ms)  | 66.4 ms  | 18.3 ms / 96.7 ms  | 0                     | 0     |
| semantic-cache  | requestToPresentMs                   | 50  | 31.0 ms (1.4 ms)  | 32.4 ms  | 16.1 ms / 32.6 ms  | 0                     | 0     |
| semantic-cache  | colorizeMs                           | 50  | 16.2 ms (1.3 ms)  | 27.2 ms  | 14.7 ms / 28.6 ms  | 0                     | 0     |

Honesty notes: cancel and inflight-replay rows count only samples that won their race; raced samples are reported, not dropped. Violations count every provenance check that failed.

## chromium — memory (MI-PERF-006)

| Figure                                  | Status   | High-water | At case              | Cases | Basis                                                                                                                                                                                                                            |
| --------------------------------------- | -------- | ---------- | -------------------- | ----- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| JS heap (main thread only, lower bound) | measured | 2.8 MiB    | mi-easy-default-full | 13    | Main-thread V8 JS heap used (CDP Performance.getMetrics JSHeapUsedSize), polled every 50 ms from navigation to the stable frame; excludes worker heaps and ArrayBuffer backing stores; a lower bound on the true peak            |
| Retained after stable (all workers)     | measured | 24.7 MiB   | mi-easy-default-full | 13    | performance.measureUserAgentSpecificMemory() total after the stable frame, in a cross-origin-isolated copy of the same build (includes same-origin workers and buffers); a post-render snapshot, not the peak during computation |

Honesty note: informational, not a gate. A figure is the maximum over one fresh page per case; "not measured" means no honest figure was obtained, and the reason column says why (unsupported engine, unavailable API, or a failed measurement). No proxy is substituted. Definitions: evidence/phase-2/README.md, "Memory high-water".

## firefox — budgets

| Case                            | Class      | coarse median (ms) | coarse budget (ms) | stable median (ms) | stable budget (ms) | verdict (coarse / stable) |
| ------------------------------- | ---------- | ------------------ | ------------------ | ------------------ | ------------------ | ------------------------- |
| mi-easy-default-full            | Easy       | 47.50              | 100                | 143.50             | 250                | pass / pass               |
| mi-easy-exterior-heavy          | Easy       | 42.50              | 100                | 104.00             | 250                | pass / pass               |
| mi-easy-main-cardioid           | Easy       | 71.00              | 100                | 170.00             | 250                | pass / pass               |
| mi-easy-period2-bulb            | Easy       | 69.00              | 100                | 159.50             | 250                | pass / pass               |
| mi-hard-rabbit-boundary         | Hard known | 55.50              | 100                | 236.50             | 600                | pass / pass               |
| mi-hard-supplied-126x           | Hard known | 51.50              | 100                | 266.50             | 600                | pass / pass               |
| mi-hard-supplied-609x           | Hard known | 51.00              | 100                | 198.00             | 600                | pass / pass               |
| mi-hard-supplied-13x            | Hard known | 55.00              | 100                | 243.00             | 600                | pass / pass               |
| mi-fallback-unknown-high-period | Fallback   | 63.00              | 100                | 641.00             | 1500               | pass / pass               |
| mi-fallback-weak-attraction     | Fallback   | 70.50              | 100                | 218.50             | 1500               | pass / pass               |
| mi-fallback-ambiguous-boundary  | Fallback   | 45.50              | 100                | 179.00             | 1500               | pass / pass               |
| mi-fallback-budget-exhaustion   | Fallback   | 66.50              | 100                | 840.50             | 1500               | pass / pass               |
| mi-scale-6mx-basilica-rim       | Scale      | 62.50              | 100                | 210.50             | 1500               | pass / pass               |

Honesty note: `requestToPresentMs` ends at the next presentation opportunity; it is not proof of paint.

## firefox — hook overhead

| Case                            | pairs | plain/hook ratio | interval       |
| ------------------------------- | ----- | ---------------- | -------------- |
| pooled (gated)                  | 286   | 1.015            | [0.996, 1.035] |
| mi-easy-default-full            | 22    | 1.003            | [0.945, 1.139] |
| mi-easy-exterior-heavy          | 22    | 1.009            | [0.896, 1.074] |
| mi-easy-main-cardioid           | 22    | 1.006            | [0.922, 1.125] |
| mi-easy-period2-bulb            | 22    | 0.984            | [0.943, 1.026] |
| mi-hard-rabbit-boundary         | 22    | 1.049            | [0.991, 1.086] |
| mi-hard-supplied-126x           | 22    | 0.987            | [0.937, 1.063] |
| mi-hard-supplied-609x           | 22    | 0.997            | [0.881, 1.041] |
| mi-hard-supplied-13x            | 22    | 1.000            | [0.946, 1.067] |
| mi-fallback-unknown-high-period | 22    | 1.058            | [0.943, 1.120] |
| mi-fallback-weak-attraction     | 22    | 0.949            | [0.865, 1.029] |
| mi-fallback-ambiguous-boundary  | 22    | 1.139            | [1.020, 1.284] |
| mi-fallback-budget-exhaustion   | 22    | 1.000            | [0.848, 1.074] |
| mi-scale-6mx-basilica-rim       | 22    | 1.058            | [0.952, 1.105] |

Ring retention: 8890 bytes measured after 32 recolors (limit 65536).

## firefox — parity and stalls

| Case                            | hash mismatches (hook/plain) | stalls |
| ------------------------------- | ---------------------------- | ------ |
| mi-easy-default-full            | 0                            | 0      |
| mi-easy-exterior-heavy          | 0                            | 0      |
| mi-easy-main-cardioid           | 0                            | 0      |
| mi-easy-period2-bulb            | 0                            | 0      |
| mi-hard-rabbit-boundary         | 0                            | 0      |
| mi-hard-supplied-126x           | 0                            | 0      |
| mi-hard-supplied-609x           | 0                            | 0      |
| mi-hard-supplied-13x            | 0                            | 0      |
| mi-fallback-unknown-high-period | 0                            | 0      |
| mi-fallback-weak-attraction     | 0                            | 0      |
| mi-fallback-ambiguous-boundary  | 0                            | 0      |
| mi-fallback-budget-exhaustion   | 0                            | 0      |
| mi-scale-6mx-basilica-rim       | 0                            | 0      |

## firefox — interactions

| Distribution    | Metric                               | n   | median (MAD)      | p95      | min / max          | provenance violations | raced |
| --------------- | ------------------------------------ | --- | ----------------- | -------- | ------------------ | --------------------- | ----- |
| cancel          | cancelAckMs                          | 50  | 1.0 ms (0.0 ms)   | 3.0 ms   | 0.0 ms / 3.0 ms    | 0                     | 17    |
| cancel          | childQuiescenceMs                    | 50  | 2.0 ms (1.0 ms)   | 4.0 ms   | 0.0 ms / 5.0 ms    | 0                     | 17    |
| inflight-replay | requestToPresentMs (replayed coarse) | 49  | 49.0 ms (13.0 ms) | 121.0 ms | 29.0 ms / 126.0 ms | 0                     | 1     |
| recolor         | requestToPresentMs                   | 50  | 47.0 ms (17.0 ms) | 87.0 ms  | 25.0 ms / 105.0 ms | 0                     | 0     |
| recolor         | colorizeMs                           | 50  | 34.0 ms (14.0 ms) | 82.0 ms  | 18.0 ms / 98.0 ms  | 0                     | 0     |
| semantic-cache  | requestToPresentMs                   | 50  | 25.0 ms (2.0 ms)  | 36.0 ms  | 20.0 ms / 38.0 ms  | 0                     | 0     |
| semantic-cache  | colorizeMs                           | 50  | 18.0 ms (1.0 ms)  | 21.0 ms  | 16.0 ms / 24.0 ms  | 0                     | 0     |

Honesty notes: cancel and inflight-replay rows count only samples that won their race; raced samples are reported, not dropped. Violations count every provenance check that failed.

## firefox — memory (MI-PERF-006)

| Figure                                  | Status       | High-water | At case | Cases | Basis                                                                                            |
| --------------------------------------- | ------------ | ---------- | ------- | ----- | ------------------------------------------------------------------------------------------------ |
| JS heap (main thread only, lower bound) | not measured | n/a        | n/a     | 0     | Firefox over WebDriver BiDi exposes no CDP, performance.memory or measureUserAgentSpecificMemory |
| Retained after stable (all workers)     | not measured | n/a        | n/a     | 0     | Firefox over WebDriver BiDi exposes no CDP, performance.memory or measureUserAgentSpecificMemory |

Honesty note: informational, not a gate. A figure is the maximum over one fresh page per case; "not measured" means no honest figure was obtained, and the reason column says why (unsupported engine, unavailable API, or a failed measurement). No proxy is substituted. Definitions: evidence/phase-2/README.md, "Memory high-water".
