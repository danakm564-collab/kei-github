# Trusted Publishing and alpha OTA (v1.2.0-alpha.2+)

## Maintainer: configure once

Review and merge the workflow before configuring npm. Create a Trusted Publisher on the npm package Settings → Trusted Publishers using these exact values:

| Field | Value |
|---|---|
| Publisher | GitHub Actions |
| Label | Kei GitHub Publisher (optional) |
| Organization or user | danakm564-collab |
| Repository | kei-github |
| Workflow filename | publish-npm.yml |
| Environment name | npm-release |
| Allow npm publish | No |
| Allow npm dist-tag | No |

No token or repository secret is required. Staging permission is implicit. Verify the workflow and environment before connecting. The immutable release must point to the verified main commit containing the workflow and package version. Dispatch **Stage npm alpha release** on main with the exact existing prerelease tag after approval, while main still points to that commit. The workflow only stages the alpha version; inspect the run and SHA-512, then approve the exact staged version in npm's website using maintainer 2FA. Never approve an unexpected staged version. Keep latest and beta unchanged. If staging or approval fails, stop and inspect rather than weakening verification. See [Trusted Publishing](https://docs.npmjs.com/trusted-publishers/) and [staged publishing](https://docs.npmjs.com/staged-publishing/).

## Users: one-time migration to the new verifier

Alpha.1 and older CLI binaries do not recognize OIDC publisher identity. Once alpha.2 is actually published and verified, use a current supported Node and npm >=11.21.3:

```sh
npx kei-github@1.2.0-alpha.2 verify
npx kei-github@1.2.0-alpha.2 update
npx kei-github@1.2.0-alpha.2 ota enable alpha
npx kei-github@1.2.0-alpha.2 ota status
npx kei-github@alpha ota check
```

For a fresh standalone install replace update with install. Review source and provenance before executing a new npm package. A verification command in a package cannot protect against executing that package itself; npm's external signature audit can independently verify the package before running it. Existing opt-in policy is retained on update. For ongoing checks, run `npx kei-github@alpha ota refresh` or launch through `npx kei-github@alpha start` (after opting in); the CLI updates the managed skill, not the CLI binary. Pinned commands or unused CLIs do not auto-update. Users who did not choose alpha are not switched to alpha. See [v1.2 guide](v12.md) for rollback and host-managed updates. ChatGPT personal and workspace skills require the host's own updates or admin sync; npm cannot change accounts or force activation.

## Verification policy

Legacy releases through alpha.1 retain the original account check. Starting with alpha.2 the verifier requires npm's staged GitHub Actions publisher and named maintainer approval, plus a successful npm signature/provenance audit including both registry publish and SLSA bundles. It matches the package version and SHA-512 with the signed subjects, pins the SLSA certificate SAN to the exact GitHub workflow on main, and checks its repository IDs, source commit and dispatch event. An unavailable audit, missing bundle, policy mismatch or old npm stops installation/OTA without replacing the managed skill. The audit uses a temporary manifest-only dependency; no code from the candidate is downloaded or executed by the audit. The OTA path separately hashes the downloaded tarball and extracts skill files only. Staging and approval have not succeeded until actual registry metadata and isolated installation verify the released package.
