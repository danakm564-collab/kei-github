# Adaptive planning and continuation (v1.3 candidate)

Use one workflow for any number of accounts and sessions. Account means an authenticated identity; session means one running agent/chat. Do not infer concurrency or available accounts from identity, plan, subscription or repository access. Adapt when capacity changes without changing task codes or creating a new project.

## Choose the least complex plan

- **Single session (default):** when capacity is unknown, assume one active session. Map the goal to deliverables, existing work, dependencies and acceptance checks. Make an ordered next-action list, prioritize prerequisites and blockers, group small related changes, and avoid new Issues for every small step. Use an existing tracking Issue if appropriate; create tracking only when authorized. Work one task at a time and update the plan from verified results.
- **Single account, multiple sessions:** only when the user confirms or the host actually supports concurrent sessions. Split independent scopes into a small batch with explicit contracts and acceptance checks. Use existing task codes, conditional claims, isolated branches and dependency rules in [tasks](tasks.md). Never assume a session has been launched.
- **Multiple accounts:** use the same plan and task rules. Each account authenticates independently and verifies its own access. Allocate independent work to available sessions, limited by actual capacity; give one copyable task prompt per assignment. Keep dependent work sequential. Do not duplicate tasks or create a permanent coordinator or new account registry.
- If capacity changes, keep the same Issue/code, scope, acceptance criteria and recorded dependencies. Recompute only remaining eligible work. Do not alter another session's claim or start overlapping work. If capacity is unclear, continue with the single-session plan instead of blocking on an unnecessary question.

For a new project plan: state the goal and current evidence; list deliverables in dependency order with a clear next step, acceptance checks and blockers; show a parallel batch only when useful. Planning is read-only unless tracking updates or implementation are authorized. For execution, follow repository rules and [tasks](tasks.md); an ordered plan is not permission to implement, merge or release.

## Save once, continue anywhere

- When the user asks to switch accounts, pause, resume elsewhere, or requests a continuation prompt, checkpoint changed facts on the same authorized Issue (or existing verified private hub record). Include repository, task/Issue, branch, verified full head SHA (or explicitly unknown), completed and remaining scope, evidence/tests, blockers, dependencies, claim state and next step. Link to existing evidence rather than copying long history; KCP/1 is optional. Never publish private context to a public repo.
- Before stopping, preserve changes on the authorized working branch if safe and requested/authorized, after required checks. If only local changes remain or saving fails, say so; another account can resume only the last verified available state. Do not falsely claim a checkpoint, push or release succeeded.
- A continuation prompt is enough for the user to copy into the next chat, with the same account or a different authorized account. It is not an authentication token, an ownership transfer, a new ticket, or a command that launches another session. For actual shared implementation, verify live access, task, branch/SHA, gates, dependencies and claim. If a prior claim is active, require the normal stopped-session release or owner-approved recovery; no takeover by age, visible session ID or generic prompt. Use the existing conditional claim rules before edits. Do not add a new transfer protocol.
- If authorized saving is unavailable, provide the same copyable prompt in chat with the limitation and last verified source; do not invent a checkpoint link. Never include credentials, private logs or data not permitted for the receiving account.

## Preserve scoped approvals and version checkpoints

- Apply [approval modes](approvals.md) to the actual scope. Continue routine authorized steps without duplicate confirmation while their conditions hold. On a new account/session, independently verify the receiving identity's access and applicable approval; a prompt or checkpoint does not transfer authorization. Preserve explicit limits and stop on changed scope, failed gates, revoked approval or conflicting claims. Ask only for genuinely missing decisions.
- A change of account/session is not an installed-version change. Keep the existing [version checkpoint](coordination.md#version-checkpoint) and [OTA/host setup](setup.md) separate. Reuse verified opt-ins only for the exact authorized account/hub/installation; never change a pin, enable OTA, or claim a host update merely because a continuation prompt was generated.

## Copyable prompt

Use the user's language. Fill only verified values; use "unknown" when unavailable. Prefer one short prompt with the source pointer rather than repeating full history.

```text
@Kei GitHub lanjutkan [TASK CODE or exact task] di [OWNER/REPO], Issue [#NUMBER or verified authorized link].
Baca checkpoint terbaru [Issue/comment or authorized hub reference], branch [BRANCH], SHA [FULL SHA or unknown].
Verifikasi akun dan akses sendiri, perubahan terbaru, dependensi, gate, klaim dan persetujuan scope yang masih berlaku sebelum bekerja. Minta hanya persetujuan yang benar-benar belum ada.
Lanjutkan [NEXT ACTION] sesuai scope dan kriteria penerimaan; laporkan hasil/tes pada Issue yang sama.
Jangan ambil klaim aktif, merge, deploy, ubah akses atau rilis tanpa izin yang berlaku.
```

For multiple independent assignments, repeat only this compact template with each verified task and next action. Preserve the explicit user restrictions; do not create tasks, change accounts, or launch sessions merely by displaying prompts.
