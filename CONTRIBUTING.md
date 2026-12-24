# Contributing

Contributions are welcome. Keep Kei GitHub portable, safe, and independent of any user's accounts or private repositories.

1. Open or find a public issue for the proposed improvement. Describe the task, scope, reproducible example and acceptance criteria. Do not include private project data or credentials.
2. Fork or use an authorized working branch. Do not edit collaborators' work or force-push.
3. Change the smallest necessary part of `skills/kei-github/SKILL.md`, its references, or its supporting tests. Keep instructions concise and validate relative reference paths.
4. Run `python3 scripts/validate.py` and `python3 -m unittest discover -s tests -v`. Add a new regression case for relevant changes. If possible, forward-test the skill in a compatible host with generic fixtures or an explicitly authorized read-only repository; distinguish local structural tests from live tests.
5. Open a PR describing changes, test results, missing checks, risks, and compatibility. Never include private hub links or secret-bearing logs.
6. Maintainers review the proposed scope and checks. A contributor must not merge or publish a release without an explicit maintainer decision.

## Release process

- Check the default branch, latest approved commit, local validator, regression tests, and GitHub Actions status.
- Inspect the distribution tree, source links, metadata, private-data scan, license, documentation and change log.
- Obtain maintainer approval before creating a release tag. Use a semantic version such as `v1.0.0` for a first stable release.
- On GitHub CLI versions supporting it, a maintainer can verify a local checkout with `gh skill publish --dry-run` and publish an approved release with `gh skill publish --tag v1.0.0`. Review the command and intended tag first; do not publish from an unreviewed branch.
- After publishing, verify the tagged source and test the installation from an isolated compatible host. Record exact version, test results and limitations. Do not claim a release until the tag and release page are verified.
