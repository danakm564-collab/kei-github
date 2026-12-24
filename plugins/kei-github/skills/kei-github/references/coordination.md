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

Read all relevant comments before and after claiming. If another active overlapping claim preceded yours, stop and agree on a split/specific handoff. Claims are comments, not exclusive locks. Do not use the age of a claim alone as permission to take over.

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
