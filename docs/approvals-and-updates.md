# Approval, private memory and automatic distribution

Introduced in the **1.2.1-alpha.1** follow-up and included in the **1.3.0-alpha.1** candidate. The maintainer and platform must independently authorize release; this does not change previous candidate approvals.

## 1. One approval for a scoped plan

| Mode | What happens |
| --- | --- |
| Ask | Ask once for missing decisions. Do not ask again for the work already assigned. |
| Approve all | Authorize the concrete listed actions, target, exact identities when required, scope and gates in one decision. |
| Automatic within scope | Routine authorized work continues without individual confirmation. New or excluded high-impact actions remain separate. |

For example: “Approve the reviewed steps to implement, test and open a PR in owner/repo. Do not merge or publish.” The agent continues through them without asking after each milestone. If the repository permits advance merge/release consent, include those precise actions and conditions in the approved plan. A generic mode does not change repository policy or grant credentials. Explicit stop/revocation, failed CI, changed approved SHA, conflicting claims and platform-required consent still stop dependent actions.

Private per-user/repo persistence is opt-in via the existing authorized hub. Without verified authorization and a configured hub, use conversation scope. No approval policy is shipped for a specific user's account.

## 2. Synchronize memory after a verified update

Use one optional choice: Sync now / Automatically sync future verified updates / Skip. Reuse the existing verified opt-in and authorized issue if present. The agent verifies the private hub identity, access and claim state, deduplicates the transition, and logs the old/new version, host route, exact source/provenance evidence if available, validation and gaps. No private data is sent to the public package. Installation does not require a hub.

The CLI emits `hubSync.status=pending-host-action` after a changed standalone update, rollback, OTA refresh or Codex sync. It does not perform an automatic remote write. Unchanged versions do not emit this receipt. A fresh host session should compare actual installed version and the authorized prior checkpoint, not guess or treat a package publication as an installed-version change.

## 3. Release without duplicate approvals

After exact approval and all required CI/reviews: merge; verify main commit/tree/signature and main CI; create the approved immutable release; dispatch the existing trusted publishing workflow; verify the staged artifact; request only mandatory pending platform approval; verify the real registry and isolated update/rollback; advance the approved reviewed release branch. Use existing stage-only Trusted Publishing and keep its pinned workflow/event provenance. A maintainer must complete npm 2FA; do not change credentials or publishing policy to bypass it. Do not stage or publish from a development branch, move an immutable tag or auto-merge unreviewed code.

## 4. Delivery depends on installation route

| Host | Automatic delivery | User control |
| --- | --- | --- |
| Standalone npm skill | One explicit opt-in `install --auto-update=stable` (or `update --auto-update=stable`), then verified check/update on `kei-github start`. | Select channel, disable or rollback. Existing installations do not silently opt in. |
| Codex Git marketplace | Approved `release/stable` tracking branch; `kei-github start` or `sync` refreshes the configured plugin. | Keep a pinned commit or select tracking; never replace a pin silently. |
| ChatGPT workspace marketplace | Workspace admin imports a reviewed release branch. Official daily sync or Sync now. | Admin controls source and availability; verify per-plugin sync results and fresh invocation. |
| ChatGPT personal Skill | Supported host update/import of the same existing skill; npm does not change this host storage. | User controls personal skill; no unsupported push to other accounts. |

Use alpha/beta only by explicit choice; production users follow stable. The CLI updates the installed local skill, not its own running executable. No always-on daemon, host access change, forced activation or universal instantaneous update is implied. A supported release channel is advanced only after package and live update verification. An offline/pinned user may remain on an earlier version.

Official: [npm staged publishing](https://docs.npmjs.com/staged-publishing/) · [ChatGPT marketplace sync](https://learn.chatgpt.com/docs/enterprise/plugin-management) · [ChatGPT Skills](https://help.openai.com/en/articles/20001066-skills-in-chatgpt).
