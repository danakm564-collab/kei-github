# Alpha.8 efficient task routing and reporting

## Verified project index

Set an explicit routing preference once for the authenticated CLI account:

```sh
kei-github task index set EX owner/repository
kei-github task index list
kei-github task claim EX-001
kei-github task index remove EX
```

The index is local to the user's home and numeric GitHub account ID. A mapping contains only the exact repository name and stable repository ID, not credentials. Set and lookup check the selected account and current writable repository access. Lookup verifies the exact code against all matching open and closed Issues in the mapped repository; missing, stale, or duplicate mappings fail closed. Changing a mapped prefix requires explicit removal before replacement. It is a routing preference, **not** proof of global code uniqueness or a grant of permission. For an unmapped/ambiguous target, specify exact owner/repository. A mapped resolution uses three API requests independent of portfolio size; regular claim checks are additional. Alpha.8 refuses an unmapped bare task code rather than scanning every repository; supply an exact repository or set the mapping first. List reports local preferences, not current remote permission verification.

## Compact output

```sh
kei-github task plan owner/repository
kei-github task plan owner/repository --full
kei-github task list owner/repository --full
kei-github task status owner/repository
kei-github task status owner/repository --full
```

Plan shows eligible tasks separately from a suggested nonoverlapping batch, total blockers and warning categories, a bounded shortlist, and dependency/cycle counts. Default claim-list and mutation reports retain counts, target session/claim, and revision; request `--full` for diagnostics. A claim result is not permission to edit or release unless the subsequent live checks pass.

## Progress and delta

Optional top-level issue metadata describes separate stages:

```text
Progress-implementation: active
Progress-pr: review
Progress-integration: pending
Progress-ci: failed
Progress-release: pending
```

Values are:

- implementation: pending, active, done, blocked
- pr: pending, open, review, changes-requested, approved, merged, closed
- integration: pending, active, passed, failed, blocked
- ci: pending, running, passed, failed, skipped
- release: pending, approved, published, failed, not-required

Missing, invalid and duplicate metadata is **unknown**. These Issue declarations are unverified: do not infer merged, CI passed or published from closure, labels or an empty queue. Verify PR head/base, CI conclusion, integration and registry/release evidence independently. Status indicates the extent of the issue snapshot, not project-wide completion if a partial issue snapshot is provided.

Use `kei-github delta BASE_SHA HEAD_SHA` to list only committed changed paths at immutable revisions. For agent workflows, `deltaReport(previous,current)` compares revision-scoped task snapshots and returns additions, removals and changed fields; it refuses contradictory data at the same SHA. `lazyTaskContext` and `relevantPaths` load only reachable prerequisite Issues and scope-relevant changed paths while retaining mandatory instructions and explicitly identified contract files. These are advisory reductions, not file access restrictions or release approval. Always read full affected sources and any necessary outside-scope contracts/instructions before edits, and never hide missing history or uncertainty.
