# Trusted Publishing and release policy (v1.2)

The npm Trusted Publisher was configured for the existing GitHub Actions workflow `publish-npm.yml`, repository `danakm564-collab/kei-github`, environment `npm-release`, with direct publish and dist-tag permissions disabled. Do not repeat the configuration or introduce secrets when it is already working. See [official policy](https://docs.npmjs.com/trusted-publishers/) and [staged publishing](https://docs.npmjs.com/staged-publishing/).

## Maintainer release gates

Where repository policy allows, the maintainer can approve one concrete conditional release plan upfront rather than re-answering the same question at each step. The current repository's specific PR approval and separate release gate remain in force; npm staged-package 2FA is mandatory. Once authorized, run the following stages in order without redundant prompts. See [approval and distribution flow](approvals-and-updates.md).

1. Review exact candidate SHA, all CI (including OS matrix), source/privacy and package contents, and prior-registry tests. Obtain explicit approval for the exact PR before merge. Verify main SHA/tree and signed commit, then run and verify main CI.
2. Obtain separate approval for a release. Create the immutable GitHub release and lightweight tag pointing at that exact reviewed main commit. Stable `vX.Y.Z` must have `prerelease=false`; alpha `vX.Y.Z-alpha.N` must have `prerelease=true`. Do not move existing immutable tags.
3. Dispatch **Stage npm release** on main with the exact existing immutable tag while main still points to it. The workflow validates the source, version, tag, commit signature and prerelease setting. OIDC stages only (`latest` for stable, `alpha` for alpha); no direct publish or dist-tag mutation command.
4. Review the staged tarball, SHA-256/SHA-512, provenance and intended tag. A maintainer separately approves the exact stage using npm 2FA and release authorization. Staging is not publication.
5. Independently verify registry tags, signatures/provenance, artifact digest, fresh exact-version installation, OTA update and rollback. Confirm old and new versions in isolated homes; do not advance a host distribution branch until approval and successful live validation. A release tag does not update ChatGPT personal Skills.

If staging, audit or approval fails, stop and inspect; never weaken TLS or verification. See [full release evidence/checklist](release-v120.md).

## Users: migration and verification

Older CLI binaries (including alpha.1) do not recognize OIDC publisher identity, and the published alpha.2 has a duplicate-config audit bug. Its package is immutable. Use a corrected trusted source or reviewed newer registry CLI. After stable publication, use the [installation and migration guide](setup.md). Choose stable only when registry `latest` is actually stable; alpha remains opt-in.

With a reviewed corrected checkout, `node bin/kei-github.mjs verify 1.2.0-alpha.2` checks the real release and artifact; it does not execute the alpha.2 executable. The `verify VERSION` command requires an exact version, not a tag/range. External `npm audit signatures --json --include-attestations` of an isolated `npm install --ignore-scripts --save-exact` can verify the package before its first execution. The verifier in a package cannot protect against initial execution of that package itself.

## Verification policy

Legacy releases through alpha.1 retain the original publisher-account check; they are not claimed to have provenance. From alpha.2 require the staged GitHub Actions publisher, named maintainer approval, successful npm registry signature/provenance audit, npm publish and SLSA bundles, exact package version and SHA-512 signed subjects, pinned workflow certificate SAN on main, repository IDs, source commit and workflow dispatch event. Missing audit, old npm, unexpected identity or bundle mismatch fail closed. The audit uses distinct empty user/global npmrc files and a temporary manifest-only exact dependency without downloading/executing candidate scripts. The package artifact is separately SHA-512 checked and parsed using bounded regular-file extraction. npm-managed install/update additionally matches bundled skill bytes against the artifact. Neither npm nor this verifier changes personal ChatGPT Skills or credential/access settings.
