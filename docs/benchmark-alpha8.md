# Alpha.8 verification checkpoint

Baseline: GitHub `36e0df58af67f9c48fdbb8b2cf8548a6610ec511` (1.1.0-alpha.7). All 53 baseline files were verified against GitHub blob SHAs. The same fixtures were passed to both planner implementations. Token counts are actual serialized JSON/instruction token counts from `gpt-tokenizer@4.1.2` with `o200k_base`; queue/ledger/API fixtures simulate data, not live multi-account requests or ChatGPT billing.

| Scenario | alpha.7 | alpha.8 |
|---|---:|---:|
| Core instruction tokens | 478 | 475 |
| 50 queued tasks | 927 | 115 |
| 250 queued tasks | 4,527 | 115 |
| 1,000 queued tasks | 18,030 | 119 |
| 100 claim heartbeat (same synthetic fixture) | 4,135 | 94 |
| Code resolution only, 30 repositories (simulated calls) | 31 | 3 |
| Code resolution only, 90 repositories (simulated calls) | 91 | 3 |
| Indexed claim, 30/90 repositories (simulated total calls; alpha.7 audit baseline) | 37 / 97 | 12 / 12 |
| Explicit repository claim (simulated total calls; alpha.7 audit baseline) | 6 | 11 |

Added live issue and final ledger revalidation intentionally costs extra explicit-repository calls to protect ownership and eligibility. Compact output is bounded; `--full` restores detailed results. The 100-claim fixture differs from the earlier ~3,840-token audit fixture; random UUID/date tokens cause slight run-to-run changes. Local timing is environment-dependent and not a live latency guarantee.

2/5/10 agents simulated on the same starting ledger revision: 1/4/9 initial stale CAS attempts, all 2/5/10 independent claims confirmed after bounded retry; overlapping claims remain excluded. Test timeouts, ambiguous writes, receipts, dependency changes, SHA changes and owner recovery. These are controlled simulations.

Reproduce from a verified alpha.7 checkout: install gpt-tokenizer@4.1.2 outside this repository, set `NODE_PATH` to its node_modules, and run `node scripts/benchmark-alpha8.mjs /path/to/alpha7`.

Verification: source validator; 7 Python regression tests; 78 Node tests; generated plugin byte equality; npm dry-run; candidate tarball installed into an empty local profile/cache and installed skill bytes compared. Registry publication, live plugin refresh and registry pilot must be verified separately after release. GitHub Actions runs are required before merge. No production deployment.

Remaining boundaries: trusted collaborators can directly edit a ledger; historic requirements not recorded in a baseline must be checked before migration; declared progress is not verified CI/release; 4,000 receipts require a reviewed archive/migration rather than unsafe eviction. Comment/checkpoint dedup is a skill-level procedure, not a GitHub comments API transactional guarantee.
