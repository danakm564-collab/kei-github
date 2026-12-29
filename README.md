# Kei GitHub

Open-source Agent Skill for GitHub engineering, repository audits, task coordination and verified handoffs. Kei GitHub is independent of GitHub and OpenAI; it does not grant access, run background agents, or store GitHub credentials.

[Installation](docs/setup.md) · [Updates & rollback](docs/v12.md) · [Approval modes & auto-update](docs/approvals-and-updates.md) · [Security](SECURITY.md) · [Releases](docs/trusted-publishing.md) · [Changelog](CHANGELOG.md)

## Choose one installation route

**Requirements:** Node.js **22.9+** and npm **11.21.3+** for the CLI; a compatible Agent Skills host; optional GitHub CLI (`gh`) for terminal GitHub and local MCP calls.

| Host | Install / verify |
| --- | --- |
| Standalone skill (local) | `npx kei-github@1.2.0 install` then `npx kei-github@1.2.0 doctor` **after the stable release is published and verified** |
| Codex plugin | `codex plugin marketplace add https://github.com/danakm564-collab/kei-github.git --ref REVIEWED_SHA` then `codex plugin add kei-github@kei-github-marketplace` |
| ChatGPT personal skill | Use the supported Skills import, editor or shared-skill installation; confirm Installed in the host. |
| ChatGPT workspace plugin | An authorized admin imports the GitHub marketplace at the reviewed SHA, then users install from their workspace. |

Replace `REVIEWED_SHA` with an exact 40-character reviewed Git commit. Do not install a plugin and standalone copy in the same host if you want to avoid duplicate discovery.

**Release status:** this source targets the unpublished 1.4.0-alpha.1 candidate, building on 1.3.0-alpha.1 adaptive planning. It does not imply npm publication or host activation. Prior stable and alpha publication gates remain unchanged; see [verified evidence and migration](docs/release-v120.md). Check actual live versions with `npm view kei-github dist-tags --json`. The published 1.2.0-alpha.2 verifier has a documented npm config collision; do not bypass it. Once the exact new candidate is published and verified, explicitly opt in to its alpha channel.

For a reviewed source checkout (no npm publication needed), use `node bin/kei-github.mjs install`. The installer copies the reviewed local bundle; it is not a proof of registry publication. See [full bilingual setup](docs/setup.md), including how to independently verify the npm package before executing it.

## First use

1. Connect GitHub through the host's official connector, or run `kei-github login` with `gh` installed and review its browser authorization. Each user authorizes their own account.
2. Use `$kei-github` or select/tag Kei GitHub in a compatible host. Ask for your accessible repositories or specify `owner/repository`.
3. Start read-only: “Show my authenticated GitHub account, repository, branch and latest checks. Do not change anything.”
4. To implement a task, supply the repo, scope and acceptance criteria. Kei verifies current rules, issues, claims, dependencies and checks; it uses a separate branch and grouped or automatic-in-scope approval modes while respecting exact merge/release gates.

| Command | Purpose |
| --- | --- |
| `kei-github doctor` | Inspect managed standalone installation and rollback |
| `kei-github verify [VERSION]` | Verify the exact registry release, attestations (required from alpha.2), and artifact SHA-512 |
| `kei-github login`, `whoami`, `repos`, `status owner/repo` | Official gh login and bounded reads |
| `kei-github ota status`, `ota check`, `ota refresh` | Check/update the local skill through the selected channel |
| `kei-github ota enable stable`, `start` | Opt in to checking/refreshing before Codex launches, not a background updater |
| `kei-github rollback` | Restore the previous local version and pause OTA |
| `kei-github sync` | Refresh an enabled Codex marketplace plugin without changing its pin |
| `kei-github mcp` | Start a local stdio MCP with three read-only tools using gh authorization |

Use `npx kei-github@1.2.0` in place of `kei-github` when you do not install globally (after stable publication). A pinned CLI does not update its own binary. Native ChatGPT skills are managed by their host; npm does not update them. For official integrations, see [distribution](docs/distribution.md).

## Coordination & context

The skill is useful with or without an optional private command center. A shared hub stores decisions and handoffs, not credentials or implicit cross-chat execution. The CLI supports unique issue codes, verified per-account repo mappings, conditional shared claims, scope and dependency guards, compact checkpoints and immutable evidence. No claim expires automatically or authorizes takeover.

Example: title an issue `[KK-001] Fix navigation`, with a `ready` label, `Scope: src/nav, tests/nav` and optional `Depends-on: #12`. Replace placeholders using the verified repo and session.

```sh
kei-github task plan OWNER/REPO
kei-github task claim OWNER/REPO KK-001
kei-github task status OWNER/REPO
kei-github task heartbeat OWNER/REPO KK-001 SESSION
kei-github task release OWNER/REPO KK-001 SESSION
```

Only initialize shared coordination after authorization and trigger checks (`task init OWNER/REPO`, `task index set KK OWNER/REPO`). For owner-approved recovery of an exact stopped session use `task recover` (preview first); see the [claims protocol](skills/kei-github/references/tasks.md). For compact context and KCP/1, see the [v1.2 guide](docs/v12.md). [Scheduler](docs/scheduler-alpha8.md) · [Ledger](docs/ledger-alpha8.md) · [Efficiency](docs/efficiency-alpha8.md).

## Context efficiency (v1.4 candidate)

`context select`, `context budget`, `context snapshot` and `context delta` use caller-provided, verified inputs via stdin. They are offline advisory helpers: mandatory instructions and live gates remain authoritative. Token counts require a separately available local tokenizer; bytes are explicitly labeled and not token estimates. No persistent private content cache, automatic GitHub writes or automatic host update. See [v1.4 usage, benchmarks and pilot protocol](docs/v14.md).

## Bahasa Indonesia

Kei GitHub membantu mengelola pekerjaan GitHub tanpa menyimpan token sendiri atau mengikat pengguna pada akun pembuat. Pilih satu jalur instalasi sesuai host. Untuk ChatGPT, gunakan Skills atau marketplace yang didukung; koneksi GitHub tetap menggunakan akun masing-masing. Untuk Codex terminal, pilih plugin atau skill lokal. [Panduan instalasi dan pembaruan tanpa ZIP](docs/setup.md).

Panggil Kei dengan nama yang didukung host, misalnya `$kei-github` atau pilih/tag Kei GitHub. Contoh: “Verifikasi repositori owner/repo, cek PR dan CI, jangan mengubah apa pun.” Pilih Tanya, Setujui semua langkah yang tercantum, atau Otomatis dalam scope; persetujuan boleh dikumpulkan sekali jika aturan repo mengizinkan. Gate khusus untuk merge/rilis/produksi/perubahan akses tetap berlaku. Pembaruan CLI/npm bukan pembaruan otomatis Skill personal ChatGPT.

## Development

```sh
python3 scripts/validate.py
python3 -m unittest discover -s tests -v
npm run check:plugin
npm test
npm pack --dry-run --ignore-scripts
```

Canonical skill: `skills/kei-github/`; generated plugin: `plugins/kei-github/`. Source checks and tests do not substitute for live authentication, platform review, or actual publication. See [CONTRIBUTING](CONTRIBUTING.md), [security policy](SECURITY.md) and [release checklist](docs/release-v120.md).

[MIT License](LICENSE).
