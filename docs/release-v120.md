# v1.2.0 stable release candidate: evidence and checklist

This candidate prepares a release; it does not publish it. Registry state below was observed on 2026-12-28 (UTC+7). Never infer live status from this historical report.

## Actual alpha.2 package verification

- Source: [`913d4af1bf6fcbdbd69e2fda15678ab07f5deb4a`](https://github.com/danakm564-collab/kei-github/commit/913d4af1bf6fcbdbd69e2fda15678ab07f5deb4a); [immutable prerelease](https://github.com/danakm564-collab/kei-github/releases/tag/v1.2.0-alpha.2); [staging run](https://github.com/danakm564-collab/kei-github/actions/runs/52232797858).
- Registry dist-tags: `alpha=1.2.0-alpha.2`, `latest=1.1.0-alpha.6`. Downloaded exact package (35 files) with npm 11.21.3 on Node 24.24.0, Linux. SHA256 `1ab0f1a570eafea9ad7f7420f8e161287acb2950062421b0de2267ba197f0cbb`. SHA512 integrity `sha512-Xy/SJm7NJf8jv4XbhskrMD1HKsWQmb3xPyPODjTjWjjDDfu1PUw4KDAn2IwUi6FFWsYsqvPvZ8O/VW/KD9j85A==`. Both matched reviewed staged artifact.
- Independent `npm audit signatures --json --include-attestations` on an actual `npm install --ignore-scripts --save-exact kei-github@1.2.0-alpha.2` produced zero invalid/missing and one verified package with npm publish and SLSA v1 bundles. Corrected source verifier confirms registry origin, staged maintainer approval, exact source SHA/workflow identity and artifact hash. See [npm audit documentation](https://docs.npmjs.com/viewing-package-provenance/).
- The immutable alpha.2 executable fails closed because the same empty npmrc was set for both user and global config. npm 11.21.3 rejects double loading. The candidate uses separate paths and tests their isolation. Do not disable TLS or audit; use the reviewed corrected verifier (`node bin/kei-github.mjs verify 1.2.0-alpha.2`).
- Actual registry installation of alpha.6 in a temporary home, followed by corrected executable `ota enable alpha`, `ota check alpha`, `ota refresh alpha`, `doctor`, and `rollback` proved update to alpha.2 and rollback to alpha.6. A same-version refresh did not change files. A live `ota` start action with opted-in policy also fetched, verified and applied alpha.2; rollback disabled the policy. This exercises the automatic-update stage, not unattended/background installation or fresh-session skill activation. Installed alpha.2 digest was `c233033fbd205a72d5560fe1826961a3d2d377194f03bf136bd98658339986f7`, alpha.6 rollback digest `b25d396d5a91c1b757d8330032eba1e6e51e4243e9cb8a081c883a9ac951467e`. Stable channel rejected alpha `latest` unchanged. The candidate also matched the actual npm-installed alpha.2 skill bytes against the verified registry artifact (`localBundleMatched=true`). Independent runtime dependency audit returned zero reported vulnerabilities; the package has no declared runtime dependencies.
- Real remote Codex CLI 0.172.0-alpha.2 marketplace installation from pinned alpha.2 SHA returned installed=true, enabled=true, version=1.2.0-alpha.2; `sync` preserved the pin. This is not workspace ChatGPT or a newer-ref upgrade.
- Real local MCP stdio process negotiated protocol 2025-11-25, listed identity/repositories/status as three read-only tools, and safely rejected unauthenticated/invalid repo calls. GitHub CLI had no authenticated local account. The official host GitHub connector is a separate route; no new credentials or scopes are necessary to test read-only connector access.

## Candidate smoke tests before publication

The v1.2.0 tarball was built with `npm pack --ignore-scripts`, installed into an isolated npm project (without scripts), and the packaged executable reported 1.2.0 and verified the real alpha.2 archive. The reviewed local candidate source updated a managed alpha.6 bundle to 1.2.0 and rolled back to the original digest. Full regression and source/plugin verification were run locally; see PR CI for other systems. A real remote Codex marketplace install of the first candidate PR head returned version=1.2.0, installed=true, enabled=true in an isolated profile; registering the local stdio MCP through `codex mcp add` and listing it also succeeded. The first Windows CI run found Git CRLF conversion caused the exact generated manifest check to fail; `.gitattributes` now forces LF for text, verified by a checkout with `core.autocrlf=true`. Re-run exact-head CI across all OSes. This is not an npm install of published 1.2.0, which cannot be performed until release.

## Reproduce after approval

On an isolated machine, independently check registry and the reviewed release first; run from a directory with no existing user install, using an isolated HOME/CODEX_HOME for pilots:

```sh
npm view kei-github dist-tags --json
npm init -y
npm install --ignore-scripts --save-exact kei-github@1.2.0
npm audit signatures --json --include-attestations
npx kei-github@1.2.0 verify
npx kei-github@1.2.0 install
npx kei-github@1.2.0 doctor
```

Test update and rollback using a separate isolated managed older install, then launch a fresh supported host to confirm activation. Run the exact `ota enable stable`, `ota check stable`, `ota refresh stable`, `doctor`, `rollback`, `ota status` workflow. Verify the previous digest and disabled consent after rollback. The release's fresh live registry tests cannot run before publication; use packed candidate and fixture regression tests before merge.

## Checklist (gates, not claims that they passed)

- [ ] Candidate review and all required source/unit/regression/package checks on exact PR head, including Linux/macOS/Windows and Node 22/24 compatibility jobs. Check dependency/audit results and documented migration.
- [ ] Maintainer approval for the exact merge; verified main SHA, signed commit, CI and matched candidate tree.
- [ ] Separate explicit stable release/publication approval. Create immutable stable GitHub release from that exact SHA, dispatch existing staged OIDC workflow, verify tarball digest and stage, then maintainer approves exact npm stage with 2FA. No credential or trusted publisher changes.
- [ ] Verify `latest=1.2.0`, expected alpha tag, signed package, exact commit and fresh installs; run live stable OTA and rollback (including alpha-to-stable) and verify native host activation on supported surfaces. Report gaps; never advance channel on failed checks.
- [ ] Approved release/stable distribution branch, controlled admin workspace import/sync and separate test user with its own GitHub credentials. Personal ChatGPT Skills need their own supported update/import and version check. Public plugin directory requires separate platform submission/review. Remote OAuth/MCP service is out of scope of this packaged release; it needs its own deployment/security approval, implementation and testing. Do not conflate local stdio MCP with a public remote endpoint.

If a post-publication failure is found, keep the known working version installed, pause OTA or rollback with the verified CLI, protect existing immutable release evidence, and prepare a reviewed patch release. Do not overwrite artifacts or silently alter dist-tags/access. See [trusted publishing](trusted-publishing.md) and [distribution](distribution.md).
