# Kei GitHub coordination reference

Use these templates only for the selected user's authorized work. They are neutral examples, not a live configuration or automatic synchronization service.

## Private hub onboarding

For a new team, opt into a private coordination repository (e.g. ai-command-center or kei-command-center). Ask the user for the exact owner, permitted repositories, and whether they want a new hub or an existing one. Verify access and repository identity before work.

Suggested files for an approved setup:
- README.md: purpose, ownership, onboarding, board and issue links.
- AGENTS.md: repository workflow, claims, boundaries, review/merge rules.
- PROJECTS.md: registry of project aliases, qualified repo names, purpose and independently verified production branch if known. Record owner/repo, visibility and access at time checked; distinguish default branch from production. Unknown fields remain unknown.
- DECISIONS.md: decision history with date/time zone, source of actual approval and scope.
- ARCHITECTURE.md: integration dependencies and contracts.
- DEPLOYMENT.md: environments, CI triggers, approval gates and rollback.
- .github/ISSUE_TEMPLATE/: optional issue templates for approved tracking.

Example registry format (placeholders only; populate with verified facts, never credentials):

| Alias | Repository | Purpose | Default branch | Production branch | Dependencies |
|---|---|---|---|---|---|
| web | <owner>/<frontend> | UI | unknown | unknown | API |
| api | <owner>/<backend> | API | unknown | unknown | database |

Optional, opt-in private preference registry: a row per authenticated login with a preferred qualified repository and date/source of user approval. Keep it in a verified private hub accessible to that login; update only when explicitly asked and authorized. Check the matching login and repository access each new session. A conversation-only selection needs no repository write. If a preference cannot be verified, ask the user to choose.

Do not create or change the user's hub on invocation alone. A board is optional; Issues remain durable records. If a hub is unavailable, explain standalone tracking in the selected repo or pause conflicting writes.

## Task claim (implementation only)

```text
Repository:
Issue:
Goal:
Acceptance criteria:
Session ID:
Role:
Time (with zone):
Scope / files:
Base ref + SHA:
Planned work branch:
Dependencies / related Issues:
Claim state: active / handed off / released
```

Read all relevant comments before and after claiming. If another active overlapping claim preceded yours, stop and agree on a split/specific handoff. Comments alone do not lock tasks. Apply the shared task protocol for coded tasks. Do not use the age of a claim alone as permission to take over.

## Integration impact matrix

One entry per affected repository or service:
- Repository/service and linked Issues/PRs
- Previous → proposed/actual behavior
- Contract changes (endpoint, schema, version, auth, environment variable names)
- Consumers and compatibility/migration strategy
- Dependency owner, rollout order, and rollback plan
- Verification performed (exact SHA, tool, result), unresolved checks/risks
- Approval or follow-up required

Never copy actual secret values, private hub URLs, raw sensitive logs, or customer data into public repos. For data/API changes, coordinate on the contract before changing independent implementations.

## Handoff / report

```text
Project / repository:
Account / hub:
Session ID:
Role:
Time (with time zone):
Task / tracking Issue:
Mode:
Status:
Branch / base SHA:
Latest commit or PR head SHA:
Changes and scope:
Integration impact:
Dependencies:
Tests/checks (passed, failed, unavailable, skipped):
PR / preview:
Blockers / risk:
Approval or decision needed:
Next step / responsible owner:
Claim state:
Memory update evidence (or not applicable / failed):
```

Attach evidence links from GitHub with secrets removed. Distinguish previous agent reports from your own evidence. If nothing was changed or claimed, say so.

## First-run read-only acceptance checks

- Authenticated account is confirmed by GitHub, or a connection blocker is reported.
- Repository is verified as explicitly selected or unambiguously resolved; similar names are not guessed.
- Coordination hub is verified/private or declared absent/inaccessible.
- Branch and relevant Issue/PR status are retrieved from the current repo; absent CI is described as absent.
- No comments, issues, branches, commits, permission changes or deployments happen from bare invocation or audit.

## Shared task protocol

- Parse "kerjakan KK-001" as a request to execute one task. Normalize the code to uppercase (2–12 letters/digits starting with a letter, hyphen, 3–9 digits). Search Issues by exact title prefix "[KK-001] " across the user's authorized writable repos or approved project registry. Verify the direct Issue and repo, excluding PRs. Never search the unrestricted public namespace for a private code. Require exactly one match; on incomplete search, duplicates or no match request the qualified repo or Issue URL. Never interpret 001 as Issue #1. For "kerjakan repo X tugas 1" use the verified project task index or an unambiguous code suffix. Resolve each item of a range separately.
- For an authorized split, use one Issue per task in the target repo. Use a distinct prefix per project, never reuse a code, check open and closed titles before and after creation. Include acceptance tests, Scope: src/ui, tests/ui and Depends-on: #12, #14 on separate lines (omit dependencies if none). Use existing ready and p0..p3 labels as appropriate. Do not create or alter labels without authority. If duplicates appear, stop and reconcile.
- "ambil tugas" selects open ready Issues, unassigned, excluding blocked, in progress, in-progress, review and done. Require all dependencies closed as completed, never treat cancellation as completion. Sort p0 first through p3 then unprioritized, then lowest Issue number. Skip conflicting scopes. For a specific code never substitute a different task. "review" and "cek tugas macet" are read-only.
- Read the target repo's .kei/claims.json on the dedicated kei/claims branch. On first authorized implementation or setup, if missing and repository rules permit, create the branch from verified default HEAD then create the file with schema 1, fresh UUID revision and empty claims array, never replace existing state. Check workflow triggers before writing. On races re-read. Never initialize on access failure or ambiguous errors.
- Use this JSON shape with fresh unique non-secret UUIDs and UTC ISO timestamps:
  {"schema":1,"revision":"uuid","claims":[{"issue":12,"code":"KK-001","scope":["src/ui"],"session":"unique-uuid","updated":"2026-01-01T00:00:00Z"}]}
- Claim atomically via fetch_file then update_file using the observed file blob SHA and explicit kei/claims branch. Preserve all other claims, rotate revision on every mutation. Reject malformed state, matching code or Issue number, and identical or ancestor/descendant paths. Missing or unsafe scope means ["*"] overlapping everything. Check legacy comments and PRs too. On contention, HTTP 409/422, timeout or uncertain result, re-read and stop unless the exact own session and revision are verified. Never retry a stale overwrite. Verify claim and latest Issue before starting work. Only then work on a separate session branch and follow repository reporting rules.
- CLI alternative with authorized gh: npx kei-github task init OWNER/REPO once, task claim KK-001 or task claim OWNER/REPO KK-001, task next OWNER/REPO, task list OWNER/REPO. These commands manage claims only. Execute the assigned work separately.
- At checkpoints and before each push, verify ownership, refresh updated using the same SHA protocol (task heartbeat OWNER/REPO CODE SESSION), and stop if superseded. Never expand scope without checking conflicts and updating the claim. Before release save a handoff with branch, SHA, tests and next step. Mark review/done or remove ready as appropriate before releasing completed work. Remove only the current session's claim via conditional update (task release OWNER/REPO CODE SESSION).
- For "lanjutkan" use the latest verified handoff. After 2 hours without heartbeat flag stale automatically during checks. Inspect commits, PR, comments and branch activity. Never steal by age. Once the prior session has explicitly handed off and stopped, or the owner confirms it stopped and approves recovery, replace that exact stale entry with a fresh session in one conditional write after rechecking dependencies and scope. Re-read before work. Otherwise leave it held and report the latest evidence. This protocol coordinates cooperating clients only.
