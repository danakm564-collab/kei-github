# Changelog

## 1.4.0-alpha.1 — candidate

- Add offline manifest-based context selection with dependency closure and mandatory path preservation.
- Add measured raw/KCP budget selection, explicit overflow, and optional local o200k tokenization (no runtime dependency).
- Add identity-scoped metadata snapshots and incremental deltas with exact prior-digest checks and explicit removals.
- Add reproducible offline token benchmark and regression tests; live host quality/total token pilots and registry publication are separate gates.

## 1.3.0-alpha.1

- Integrate the v1.2.0 and 1.2.1-alpha.1 candidate features with adaptive single-session, single-account parallel and multi-account planning.
- Reuse the same authorized GitHub Issue and checkpoint for a copyable continuation prompt; no separate account-transfer or credential protocol. Preserve scoped approvals, claim gates and version-checkpoint boundaries.
- Alpha distribution only; registry publication and host activation require separate verified evidence.

## 1.2.1-alpha.1 — proposed follow-up (unpublished)

- Offer grouped and scoped automatic approval modes; avoid duplicate prompts while preserving exact authorization and mandatory CI/review/platform gates.
- Emit a local version-transition receipt for optional private-hub reconciliation, without automatic remote writes or private configuration in the public bundle.
- Opt into launch-time verified OTA during one install/update command; preserve default opt-out, channel, rollback and host limitations.

## 1.2.0 — proposed stable release

- Correct npm verifier configuration isolation (distinct user/global npmrc paths), add cross-platform npm invocation and regression coverage.
- Verify registry archive bytes against signed integrity, and match the local bundled skill before npm-managed install/update; allow `verify VERSION` for a reviewed older published release.
- Keep opt-in OTA, fail-closed channels and rollback; support version-checked staged stable publishing with existing OIDC workflow and maintainer 2FA, without direct publish.
- Consolidate installation, migration, Codex/MCP and ChatGPT documentation; add multi-OS/Node CI compatibility jobs and canonical LF checkout for reproducible generated manifests. See [release gates](docs/release-v120.md).

## 1.2.0-alpha.2

- Staged Trusted Publishing, exact workflow/subject and npm SLSA/matching attestations. Published alpha package; discovered immutable executable's npm config collision during live validation.

## 1.2.0-alpha.1

- Managed standalone OTA, versioned compact KCP/1 checkpoints, context routing, isolated immutable evidence cache, private-hub index and safe fallback.

## 1.1.0 alpha series

- Local skill installer and rollback, marketplace plugin, GitHub CLI adapter and local read-only MCP.
- Conditional shared claims, owner-approved stopped-session recovery, deterministic dependency-aware scheduler and compact CLI output.
