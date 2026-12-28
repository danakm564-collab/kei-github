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

## Compact hub compatibility

Use schema-1 `.kei/index.json` and `.kei/snapshot.json` only in an explicitly authorized private hub, with source blob identities and legacy document pointers. Keep original Issues, comments, decisions and release requirements. Read the [context guide](context.md); if source hashes differ, summaries are missing/ambiguous or access is unclear, fall back to full relevant originals. Update only changed facts on the authorized Issue or reviewed hub branch. Do not rewrite history or treat a compact checkpoint as a claim, approval or evidence of CI.

## Version checkpoint

After a verified installed-version change, reconcile the existing private hub (if any) for this authenticated account and project's authorized tracking Issue. Record previous and new version, host/installation route, exact source SHA or signed artifact evidence if available, time, verification and remaining gaps. Distinguish registry publication, installed bundle and active host. Never claim activation solely from a package version.

- With an existing explicit sync preference covering the exact private hub and Issue, verify identity, hub visibility/access and relevant live claims; update only changed facts directly. Use a deterministic transition identity (account, hub Issue, host/installation identity if authorized, old/new version, source digest, operation receipt); check the current checkpoint before posting. Never copy secret, raw private data, or private hub details to the public distribution repository. Stop on ambiguous/unavailable write results; reconcile before retrying. Keep originals.
- Without such a preference, on a verified version transition offer one concise choice: Sync now / Automatically sync future verified version changes to this authorized private hub / Skip. Reuse an explicit current answer; no new hub, tracking Issue or publication by default. Without a configured hub, offer setup separately only if requested. Never block an otherwise independent install/update on optional hub sync.
- A CLI `hubSync.status=pending-host-action` is a request for the authorized host/agent to reconcile, not a completed remote write. A repeated version or an unverified activation is not evidence of a new update. On fresh invocation use the latest verified checkpoint; if evidence is absent, report uncertainty instead of inventing the previous version or repeatedly asking. A registry release alone is not a personal installation transition.
