# Instalasi Kei GitHub tanpa ZIP

Pilih **satu** cara: npm (skill mandiri), plugin Codex, atau Skills/marketplace ChatGPT. Jangan gunakan dua salinan pada host yang sama. Pengguna tidak perlu akun npm untuk paket publik; izin GitHub selalu terpisah.

## 1. Skill mandiri / standalone

Gunakan Node.js 22.9+ (disarankan LTS terbaru yang didukung), npm 11.21.3+, dan host yang membaca `~/.agents/skills`. Periksa `node --version` dan `npm --version`. Versi stabil 1.2.0 **harus sudah terbit** sebelum menggunakan perintah berikut. Periksa versi dan attestation pada [npm](https://www.npmjs.com/package/kei-github); saat persiapan release, latest masih alpha lama. Jangan gunakan installer alpha.2 yang mengalami kegagalan audit konfigurasi npm.

Untuk memverifikasi paket tanpa menjalankan kodenya, pada direktori kosong/terisolasi:

```sh
npm init -y
npm install --save-exact --ignore-scripts kei-github@1.2.0
npm audit signatures --json --include-attestations
```

Pastikan audit lulus, package/source commit cocok dengan rilis GitHub yang disetujui, dan hasil tidak mempunyai signature/attestation invalid atau missing. Baru jalankan CLI. Pilih salah satu:

```sh
npx kei-github@1.2.0 install
npx kei-github@1.2.0 doctor
```

atau:

```sh
npm install -g kei-github@1.2.0 --ignore-scripts
kei-github install
kei-github doctor
```

Dari checkout source **yang sudah ditinjau** (tanpa npm registry): `node bin/kei-github.mjs install` lalu `node bin/kei-github.mjs doctor`. Gunakan `git checkout --detach REVIEWED_SHA` sebelum menjalankan. CLI paket npm memverifikasi identitas/provenance, unduhan SHA-512 serta kesesuaian bundle lokal dengan artefak npm. Pada source checkout, kepercayaan berasal dari commit yang sudah ditinjau, bukan klaim verifikasi registry otomatis.

### Update dan rollback

The 1.2.1-alpha.1 update flow is included in the 1.3.0-alpha.1 candidate: for a reviewed checkout, `node bin/kei-github.mjs install --auto-update=stable` or `update --auto-update=stable` combines installation and explicit local OTA consent. Choose alpha/beta deliberately, and launch via `kei-github start` to check updates. Without the flag, existing opt-in settings are not changed. After a verified version change, the CLI reports a pending optional hub checkpoint; it does not write to GitHub. See [approval modes and updates](approvals-and-updates.md).

Untuk migrasi pertama dari executable lama, setelah 1.2.0 dipublikasikan dan diverifikasi:

```sh
npx kei-github@1.2.0 verify
npx kei-github@1.2.0 update
npx kei-github@1.2.0 ota enable stable
npx kei-github@1.2.0 ota status
npx kei-github@1.2.0 ota check stable
```

Untuk update otomatis sebelum Codex dibuka, pilih `kei-github start` (setelah opt-in) atau perintah npx dengan versi executable yang dipercaya. `ota refresh stable` memperbarui skill lokal saja, tanpa memulai Codex. `ota disable` menghentikan opt-in; `rollback` mengembalikan satu versi dan menonaktifkan opt-in. `uninstall` menghapus skill terkelola beserta riwayat rollback, bukan CLI, plugin, atau akun GitHub. Jangan menimpa instalasi yang diedit pengguna. Versi CLI binary perlu diperbarui eksplisit; pinned command tidak mengikuti pembaruan binary.

## 2. Codex plugin

Gunakan Codex CLI yang mendukung marketplace. Ganti `REVIEWED_SHA` dengan commit rilis yang disetujui dan tersedia secara publik:

```sh
codex plugin marketplace add https://github.com/danakm564-collab/kei-github.git --ref REVIEWED_SHA
codex plugin add kei-github@kei-github-marketplace
codex plugin list --marketplace kei-github-marketplace --json
```

Periksa versi, `installed` dan `enabled`, lalu mulai sesi baru. CLI helper `kei-github codex REVIEWED_SHA` melakukan pemeriksaan dan instalasi serupa. `kei-github sync` menyegarkan marketplace tanpa mengubah pin; `kei-github start` menyinkronkan plugin sebelum membuka Codex jika tidak ada standalone. Pin commit tidak bergerak. Tracking branch `release/stable` memerlukan branch rilis yang sudah ada dan telah disetujui. Jangan mengikuti branch pengembangan.

## 3. ChatGPT

- Personal Skill: buka **Plugins → Skills**, gunakan fitur import/editor/create with chat yang didukung atau instal skill dari **Shared with me / Shared by workspace**. Permintaan chat untuk mengimpor folder `skills/kei-github` hanya meminta host melakukan instalasi; tidak menjamin built-in installer tersedia. Konfirmasi di Installed dan periksa versi dalam sesi baru.
- Workspace plugin: admin berwenang membuka **Admin → Plugins → Add → Import marketplace**, memasukkan source `https://github.com/danakm564-collab/kei-github`, Path kosong dan reviewed SHA. Tinjau hasil serta akses pilot; pengguna memasang melalui Plugins. Jika rilis channel/branch tersedia, admin dapat mengaktifkan tracking dan memverifikasi sync sesuai platform. CLI `kei-github chatgpt REVIEWED_SHA` hanya menampilkan pengaturan; tidak memasang apa pun.
- Instalasi npm, GitHub release dan CLI OTA **tidak** memperbarui personal Skill ChatGPT. Direktori plugin publik dan sync akun kedua membutuhkan proses/pilot yang terpisah; jangan menyatakan berhasil sebelum ada bukti.

Referensi resmi: [Skills in ChatGPT](https://help.openai.com/en/articles/20001066-skills-in-chatgpt), [plugin packaging](https://developers.openai.com/plugins/build/plugins), [workspace imports](https://learn.chatgpt.com/docs/enterprise/plugin-management).

## 4. GitHub dan MCP

Hubungkan GitHub memakai konektor resmi host; untuk lokal gunakan `kei-github login` (GitHub CLI `gh auth login --web`), lalu `kei-github whoami` dan `kei-github status owner/repo`. Tinjau consent; jangan kirim secret/password/OTP di chat. Local MCP opsional, bukan OAuth server remote. Dengan CLI global yang terverifikasi, versi Codex yang mendukungnya dapat mendaftarkan `codex mcp add kei-github -- kei-github mcp`. Gunakan `codex mcp list`, lalu uji tools read-only. Tidak perlu registrasi OAuth app baru untuk alur resmi ini. [Manual gh](https://cli.github.com/manual/gh_auth_login).

Pelajari [distribusi dan pilot](distribution.md), [OTA dan konteks](v12.md), dan [catatan rilis/migrasi](release-v120.md).
