# Kei GitHub

```sh
npx kei-github install
```

Node.js 22+. Check the npm publisher `danakm`, repository `danakm564-collab/kei-github` and release integrity before running code. The CLI checks registry metadata during NPX installation. It writes a local user skill. ChatGPT account setup requires a host that supports saving personal skills and separate GitHub authorization. Only the host can offer a Connect button.

[![Install Kei GitHub](docs/install-button.svg)](docs/setup.md)

**Repository-aware AI engineering coordination, from onboarding to verified handoff.**

Kei GitHub is an open Agent Skill for coordinating work across individual GitHub repositories and teams. It resolves the user's authorized account and project, uses current evidence from GitHub, and guides status checks, planning, implementation, reviews, cross-repository integrations and releases. The alpha distribution adds a local CLI and marketplace plugin; it is not a hosted GitHub App, background service, or credential manager.

[Installation](#installation) · [First use](#first-use) · [Workflow](#how-it-works) · [Bahasa Indonesia](#bahasa-indonesia)

## Quick start

**Prerequisites:** a host supporting Agent Skills and an authorized GitHub connector, CLI or MCP. The skill does not grant GitHub permissions or perform unattended work.

### Installation

**Tanpa ZIP · pilih satu tujuan**

Gunakan Node.js 22+, Git, dan SHA lengkap dari commit yang sudah ditinjau dan memuat perintah ini. Ganti kedua `SHA` dengan nilai yang sama. Jalankan hanya perintah untuk tujuanmu.

- **Codex** — `npx github:danakm564-collab/kei-github#SHA codex SHA` mendaftarkan marketplace, memasang plugin, lalu memeriksa status aktif. Memerlukan Codex CLI dengan dukungan plugin dan keluaran JSON. Tidak memerlukan `gh skill`.
- **ChatGPT** — `npx github:danakm564-collab/kei-github#SHA chatgpt SHA` hanya menampilkan pengaturan impor. Admin workspace yang mendukung impor bisa langsung membuka **Admin → Plugins → Add → Import marketplace**, mengisi Source dengan `https://github.com/danakm564-collab/kei-github`, membiarkan Path kosong, dan memasukkan SHA tersebut. Setelah admin memberikan akses, pilih Kei GitHub di Plugins. [Panduan admin](docs/distribution.md#2-workspace-pilot-ota-admin-action).

**OTA pilot (marketplace; no manual ZIP)**

A reviewed checkout containing the marketplace can be registered and installed in supported Codex environments:

```sh
codex plugin marketplace add .
codex plugin add kei-github@kei-github-marketplace
```

For eligible ChatGPT workspaces, an admin can import the marketplace from this GitHub repository and configure sync. A local marketplace installation does not prove live workspace import or public directory availability. See [distribution and pilot runbook](docs/distribution.md) for exact setup, versions, rollback and release gates.

**Kei CLI (alpha)**

From the reviewed source directory with Node 22+:

```sh
node bin/kei-github.mjs install
node bin/kei-github.mjs doctor
```

Use the same command prefix for `update`, `rollback`, `uninstall`, `login`, `whoami`, `repos`, and `status owner/repo`. The CLI installs the bundled version; npm delivery requires approved registry publication. The optional `mcp` command exposes a local, experimental read-only stdio MCP. Do not install a standalone skill as well as the plugin unless duplicate discovery is desired.


**GitHub CLI (when your version supports agent skills)**

After a tagged release that contains the skill, install it for your user or current project:

```sh
gh skill install danakm564-collab/kei-github skills/kei-github --agent codex --scope user
```

For a project-local installation, use `--scope project`. Confirm that `gh skill install --help` is available; the command is a preview feature and some CLI versions lack it. Inspect the skill before installing. Use a published tag or commit with `--pin` if you require a fixed version.

**Manual installation for Codex CLI**

Clone the public source using Git, then copy the skill directory into your user skill directory. Review the source and choose a release or trusted commit first. These commands do not overwrite an existing installation.

Linux/macOS:

```sh
git clone https://github.com/danakm564-collab/kei-github.git
mkdir -p "$HOME/.agents/skills"
test ! -e "$HOME/.agents/skills/kei-github" &&
  cp -R kei-github/skills/kei-github "$HOME/.agents/skills/kei-github"
```

Windows PowerShell:

```powershell
git clone https://github.com/danakm564-collab/kei-github.git
$skills = Join-Path $HOME '.agents/skills'
$target = Join-Path $skills 'kei-github'
New-Item -ItemType Directory -Force $skills | Out-Null
if (Test-Path $target) { throw 'Kei GitHub is already installed; review before replacing.' }
Copy-Item -Recurse '.\kei-github\skills\kei-github' $target
```

For project-only installation, copy the same skill folder into the project's `.agents/skills/` directory. Start a new agent session to discover a newly added skill if needed. Other Agent Skills hosts may use different locations or import mechanisms.

**ChatGPT / supported Skills UI**

Use your host's supported Skills import or share mechanism to add the complete `skills/kei-github` directory, if available. In a host supporting a shared skill link, install the shared skill and invoke it by name. The public source alone does not put a skill in every ChatGPT installation or plugin directory. Use the official GitHub integration/connection flow in that host when available. A chat prompt such as “install Kei GitHub from this repository” is a request to use the host installer, not a universal built-in command.

Documentation: [Agent Skills](https://agentskills.io/), [OpenAI skill guide](https://learn.chatgpt.com/docs/build-skills), [GitHub CLI skill install](https://cli.github.com/manual/gh_skill_install).

### First use

1. Connect GitHub through your host's official integration. For an authorized terminal environment using GitHub CLI, run `gh auth login` interactively if needed, then `gh auth status`. Never paste a password or access token into chat.
2. Invoke Kei GitHub. In a compatible host, use `$kei-github` or select/tag its skill name. Explicitly identify a repository or ask for accessible choices.
3. Start with a read-only status check. Confirm the authenticated account, permissions, repository, relevant branch and evidence.
4. Optionally select an existing private coordination hub. A single repository works without any hub. Persist a preferred project only on explicit request using an authorized private registry.
5. Assign a scoped task. Review changes, checks and approvals before merging or releasing.

Example prompts:

- “Use $kei-github to list my accessible repositories; do not change anything.”
- “Use $kei-github to audit owner/project PR #42. Check the head SHA, CI and reviews. Do not post a review.”
- “Use $kei-github to select owner/project as my active project in this conversation.”
- “Use $kei-github to implement the assigned login fix on a separate branch. Open a PR after checks; don't merge.”
- “Use $kei-github to map integration dependencies across owner/web and owner/api; report contract changes.”

### How it works

| Mode | Typical behavior |
|---|---|
| Setup / status | Verify account, repository and context; no unsolicited writes |
| Audit / plan | Gather evidence or propose scoped work |
| Implement | Track authorized task, check claims, isolated branch, test, reviewable PR |
| Integration | Verify contracts and per-repository dependencies, compatibility and rollout order |
| Merge / release | Explicit current scope-specific approval and actual release verification |

For a shared team, use a private coordination repository (optional) containing project registry, decisions and tracking issues. The public source does not store the user's private memory. Issue claims are advisory, not locks; dashboards summarize state and do not run agents. Different agents must each authenticate and have the required access. A successful preview or mergeable PR is not proof of successful CI or a production release.

## Repository layout

```text
skills/kei-github/
  SKILL.md
  agents/openai.yaml
  assets/icon.svg
  references/coordination.md
scripts/validate.py
tests/
.github/workflows/validate.yml
```

## Validate and contribute

```sh
python3 scripts/validate.py
python3 -m unittest discover -s tests -v
```

The checks use Python's standard library only and validate source structure, local reference paths, and common credential patterns. They do **not** replace review, secret scanning or live authenticated end-to-end tests. See [CONTRIBUTING.md](CONTRIBUTING.md) and [SECURITY.md](SECURITY.md).

## Bahasa Indonesia

**OTA tanpa ZIP:** setelah marketplace disetujui, admin workspace ChatGPT yang memiliki fitur impor GitHub dapat memasang dan menyinkronkan paket dari repositori. Pilot lokal menggunakan `codex plugin marketplace add .` dan `codex plugin add kei-github@kei-github-marketplace`. CLI alpha dapat dipakai dari checkout yang sudah ditinjau dengan `node bin/kei-github.mjs install`. Login tetap menggunakan konektor resmi atau `gh`; tidak ada login otomatis. Plugin publik ChatGPT dan MCP remote belum tersedia. [Panduan distribusi](docs/distribution.md).


Kei GitHub adalah skill universal untuk koordinasi pengembangan repositori GitHub. Pengguna tidak harus memakai akun atau Command Center milik pembuat skill. Pasang skill pada host yang mendukung Agent Skills, hubungkan akun GitHub masing-masing, lalu pilih repositori yang diizinkan. Untuk GitHub CLI yang mendukung `gh skill install`, gunakan perintah instalasi di atas ketika rilis telah tersedia. Jika belum mendukung, gunakan langkah instalasi manual.

Contoh setelah instalasi:

- “@Kei GitHub tampilkan repo saya, jangan ubah apa pun.”
- “@Kei GitHub gunakan owner/nama-repo sebagai proyek aktif.”
- “@Kei GitHub audit PR #42 di owner/nama-repo.”
- “@Kei GitHub lanjutkan tugas terverifikasi terakhir yang relevan.”
- “@Kei GitHub integrasikan frontend dan backend dengan pengujian kontrak yang jelas.”

Tag/nama panggilan tergantung pada host. Skill tidak bisa menjamin login otomatis, sinkronisasi seluruh chat, eksekusi agen latar belakang, atau izin tulis. Semua akses tetap mengikuti autentikasi GitHub pengguna masing-masing. Gunakan hub privat opsional untuk keputusan, progres, klaim kerja dan serah terima antaragen. Jangan terbitkan informasi proyek privat ke repo publik. Merge dan deployment produksi memerlukan persetujuan eksplisit untuk lingkup yang tepat.

## License

[MIT](LICENSE). Kei GitHub is community-maintained source and is not an official GitHub or OpenAI service.

## Tugas lintas akun

Ketik **kerjakan KK-001** pada chat yang sudah mengaktifkan Kei GitHub. Gunakan judul Issue seperti `[KK-001] Perbaiki navigasi`, label `ready`, prioritas opsional `p0` hingga `p3`, serta baris `Scope: src/nav, tests/nav` dan `Depends-on: #12` jika diperlukan. Kode harus unik. Semua akun perlu izin tulis pada repo yang sama. Untuk pembaruan dari versi lama, gunakan `npx kei-github@latest update`.

CLI memerlukan GitHub CLI terautentikasi. Tetapkan index prefix sekali sebelum klaim tanpa nama repo. Ganti OWNER/REPO dan SESSION dengan nilai yang sesuai.

```sh
npx kei-github task init OWNER/REPO
npx kei-github task index set KK OWNER/REPO
npx kei-github task claim KK-001
npx kei-github task list OWNER/REPO
npx kei-github task heartbeat OWNER/REPO KK-001 SESSION
npx kei-github task release OWNER/REPO KK-001 SESSION
```

Gunakan `task next OWNER/REPO` untuk mengambil satu tugas prioritas. CLI mengelola klaim, agen mengerjakan tugas. Alpha.8 meminta pemetaan prefix terverifikasi atau repo eksplisit, bukan memindai seluruh akun. Gunakan `task claim OWNER/REPO KK-001` jika perlu. Semua sesi harus mengikuti [protokol yang sama](skills/kei-github/references/tasks.md). Klaim disimpan pada branch kei/claims dan terlihat sesuai akses repo. Jangan masukkan rahasia. Periksa pemicu CI sebelum inisialisasi. ID sesi membantu koordinasi dan tidak membatasi izin pengguna lain. Dua jam hanya penanda untuk pemeriksaan. Pemulihan oleh pemilik tidak memiliki waktu tunggu minimum.

## Mode hemat token (default sejak 1.1.0-alpha.5)

Panduan dipilih sesuai tugas. Untuk menelusuri perubahan lokal gunakan `kei-github delta BASE_SHA HEAD_SHA` dengan dua SHA commit lengkap. Periksa juga perubahan yang belum di-commit. Hasil JSON CLI ringkas secara default. Tambahkan `--pretty` sebelum subperintah untuk indentasi. Pemeriksaan izin, klaim, kriteria penerimaan dan tes wajib tetap berjalan.

Untuk mengukur token instruksi, siapkan folder skill dari commit `da89f8ceaf7e1bf581b73d4c9d2ba9bcaa2e5104`, pasang gpt-tokenizer@4.1.2 di direktori sementara dan jalankan `NODE_PATH=/path/to/node_modules node scripts/measure-context.cjs /path/to/old/skills/kei-github`. Lima skenario memuat setiap panduan yang relevan sekali. Hasil ini tidak mencakup percakapan, penalaran, keluaran alat atau biaya akun.

### Pemeriksaan cepat mulai 1.1.0-alpha.6

Gunakan `kei-github task plan OWNER/REPO` untuk membaca antrean tanpa menulis. Memerlukan akses proyek dan ledger yang sudah diinisialisasi. `queued` menghitung label ready. `checkFirst` menunjukkan kandidat untuk diperiksa lebih lanjut. `inspectDependencies` mengurutkan prasyarat berdasarkan jumlah tugas antrean yang menunggu langsung. `cycles` menandai siklus antar-Issue terbuka berkode. `rows` menjelaskan penghambat. Periksa komentar, basis kerja, kontrak dan izin secara terpisah.

Gunakan repo eksplisit jika telah diketahui agar tidak memindai akun. Saat mengambil tugas, prasyarat harus ditutup sebagai completed dan bebas klaim. Gate STOP/HOLD terstruktur atau label hold memerlukan rekonsiliasi yang sah; narasi historis saja tidak memblokir. Jangan menghapus peringatan untuk memaksa tugas berjalan. Scope kosong/tidak valid ditolak untuk klaim baru; wildcard lama tetap memblokir sampai dipulihkan secara sah. Revisi ledger lain dapat diterima setelah entri sendiri terbukti sama dan bebas konflik. Jangan mulai kerja tanpa pemeriksaan langsung setelah klaim. Klien lama perlu diperbarui untuk menerapkan aturan baru.

### Pemulihan klaim mulai 1.1.0-alpha.7

Pemilik repo pribadi atau pemilik organisasi yang aktif dengan akses tulis dapat melepas klaim segera setelah memastikan sesi tersebut berhenti dan mengizinkan pelepasan. Dua jam hanya pengingat. Usia klaim tidak memberi izin. Gunakan akun pemilik yang terautentikasi melalui GitHub CLI.

```bash
npx kei-github@latest task recover OWNER/REPO KK-001
npx kei-github@latest task recover OWNER/REPO KK-001 SESSION LEDGER_SHA --confirm-stopped --approve-release
```

Perintah pertama hanya membaca. Cocokkan Issue, aktivitas branch, PR, komentar, commit dan hasil terakhir sebelum menyetujui. Untuk perintah kedua ganti SESSION dan LEDGER_SHA dengan session dan ledgerSha dari hasil pertama. Kedua opsi menyatakan konfirmasi berhenti dan izin pemilik. Program tidak dapat mendeteksi sendiri apakah sesi ChatGPT sudah berhenti. Jika data berubah atau hasil belum pasti, periksa ulang dan jangan mengulang otomatis.

Pemulihan hanya melepas klaim. Tugas tetap memerlukan pemeriksaan dan klaim baru jika akan dilanjutkan. Gunakan release biasa hanya untuk sesi sendiri. Ini protokol kerja sama. Pengguna yang bisa menulis langsung ke branch ledger tetap dapat mengubahnya di luar CLI.

### Scheduler dan ledger alpha.8

Gunakan `task index set PREFIX OWNER/REPO` untuk pemetaan lokal per identitas GitHub, `task index list` untuk melihatnya, dan `task index remove PREFIX` untuk menghapusnya secara eksplisit. Repo diperiksa ulang saat digunakan. Gunakan `task plan OWNER/REPO --full` untuk semua baris, `task status OWNER/REPO --full` untuk deklarasi progres, dan `--operation ID` untuk replay dengan ID operasi yang sama. Output ringkas mempertahankan jumlah, revisi dan peringatan. Lihat [scheduler](docs/scheduler-alpha8.md), [ledger](docs/ledger-alpha8.md) dan [efisiensi](docs/efficiency-alpha8.md). Status deklaratif bukan bukti CI atau publikasi.


## v1.2 candidate: OTA and compact context

The new source candidate adds opt-in registry-backed OTA for a managed standalone skill, fast/standard/deep routing, per-session immutable blob reads, versioned KCP checkpoints and optional private-hub index/snapshot validation. Keep the source evidence and all live gates. See [v1.2 guide](docs/v12.md) for usage, compatibility, release requirements and verification boundaries. This branch is not a published release.

### Trusted Publishing (alpha)

See the [Trusted Publishing and OTA migration guide](docs/trusted-publishing.md) for maintainer configuration, approval and verified alpha updates. The alpha channel is opt-in.
