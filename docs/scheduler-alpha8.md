# Scheduler and task metadata (alpha.8)

The same scheduler evaluates planning, automatic next-task selection and an explicit claim on a given issue/ledger snapshot. A plan is advisory: `eligible` describes a task's true eligibility on that snapshot; `checkFirst` is a compatible, prioritized batch. A `batchConflict` is only a recommendation to defer that eligible task, not a new hard blocker. Recheck live state and authorization before claiming or working.

## Issue fields

Use one unique task code as the exact title prefix, e.g. `[EX-012] Add tests`. Keep metadata at the top level of the Issue body, outside fenced examples and quotes.

```text
Scope: src/ui, tests/ui
Priority: p1
Depends-on: #12, contract:#14, integration:#16, activation:#18
```

- Every new claim requires a nonempty, explicit, comma-separated list of distinct repository-relative paths. Each path uses safe path components (letters, digits, dot, underscore, hyphen); no absolute paths, traversal, wildcard, empty component or Git metadata directory. One optional trailing slash is normalized. A missing or invalid scope blocks that task, not the entire repository. Old ledger claims with `["*"]` still conservatively conflict with every scope; never silently rewrite them. Review shared resources in addition to path overlaps.
- Bare `#12` means the same as `implementation:#12`: a prerequisite Issue must be closed with state reason `completed` and its claim must be gone. Merely closed, not planned, or a PR is not sufficient.
- `contract:#14`, `integration:#16` and `activation:#18` additionally require the relevant completed milestone Issue to have respectively the `kei:contract`, `kei:integration` or `kei:activation` label. Milestones should be distinct Issues with actual contract acceptance, integration proof or release evidence. This is a scheduling checkpoint, not proof of a merged PR, green CI, permission to activate, or deployed production. Verify actual evidence and relevant approval before dependent edits or publishing. Typed dependencies never override a legacy requirement.
- An unknown, cyclic, claimed, incomplete or unproven dependency blocks work. If a verified earlier dependency list exists, store it in the ledger's optional `dependencyBaseline` map (Issue number -> array of `{issue,kind}`). On removal or retyping, preserve those requirements and block the task unless the change is specifically approved. For pre-alpha.8 tasks without a baseline, establish it from trusted task history before accepting weakened requirements; a fresh body alone cannot reconstruct removed history.
- Dependency additions do not weaken requirements. Updating the baseline is a conditional ledger write, not a side effect of a read-only plan.
- Priority labels `p0` through `p3` must agree with the optional `Priority:` field. Multiple rank labels or inconsistent/invalid declarations block the affected task. Ordering: rank, decreasing distinct dependent tasks unlocked, fewer competing path scopes, older queue date, then Issue number. A path-prefix index finds scope conflicts without scanning every disjoint pair. This is deterministic and favors compatible work, not a global optimality guarantee.

## Current gates and approvals

`Gate: STOP` and `Gate: HOLD` are live blockers. Existing blocking labels and standalone legacy STOP/HOLD/DO NOT START lines remain blockers. Historical prose, quoted lines, code examples and HTML comments are not treated as live gates. Unknown, malformed or duplicate gate declarations are blocked.

An explicit clearance requires the current field and an evidence reference:

```text
Gate: CLEAR
Gate-id: gate-uuid-001
Gate-evidence: https://github.com/example/project/issues/12#issuecomment-1234
```

Assign a fresh, unique `Gate-id:` to each new structured STOP/HOLD decision; never reuse it for a subsequent gate. The clearance must match the decision being lifted and the latest verified owner decision.

A dependency change uses `Dependency-evidence:` with an equivalent Issue comment URL. Issue body strings or a visible URL do not establish approval. Callers must fetch the specified comment, verify the current owner or authorized org owner's identity and verify the exact decision concerns the same task and current change/gate; reject stale, superseded, malformed or unrelated decisions. A remaining hold label still blocks after gate clearance. Do not weaken safety because evidence is missing.

The scheduler only accepts evidence through an independently verified programmatic approval array, never from Issue text:

- `{type:'gate-clear', issue:12, gateId:'gate-uuid-001', evidence:commentUrl, verified:true}`
- `{type:'dependency-change', issue:12, evidence:commentUrl, before:[{issue:14,kind:'contract'}], after:[], verified:true}`

The before/after arrays must exactly match the canonical sets for the verified change; removals and retyping stay blocked until they do. Callers must not set `verified:true` based solely on user-supplied or repository text. A clearance for one gate or dependency list does not authorize other tasks, a production deployment or release.

**Migration:** the CLI retains each selected task’s dependency baseline on its first successful alpha.8 claim. Unrecorded alpha.7 Issue history is not reconstructed; import or verify prior approved requirements before claiming previously edited work. The ledger and linked owner evidence must be trusted by collaborators.
