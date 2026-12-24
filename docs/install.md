# Panduan instalasi Kei GitHub (tanpa ZIP manual)

English readers: see [README](../README.md) and the [distribution runbook](distribution.md).

Kei GitHub adalah Agent Skill open source. Pilih **satu** jalur sesuai host yang digunakan; jangan memasang skill standalone sekaligus plugin yang memuat skill sama jika tidak ingin muncul duplikat.

| Saya ingin... | Pilih jalur |
|---|---|
| Menambahkan Kei GitHub melalui percakapan ChatGPT | [Install lewat chat](#1-install-lewat-chatgpt) |
| Membagikan skill kepada rekan satu workspace | [Shared Skill](#2-shared-skill-di-chatgpt) |
| Menjalankan installer langsung dari GitHub | [NPX](#3-install-melalui-npx) |
| Memiliki perintah `kei-github` di terminal | [npm global](#4-install-melalui-npm-global) |
| Memasang plugin di Codex | [Marketplace Codex](#5-install-plugin-di-codex) |
| Memakai OTA untuk pengguna workspace ChatGPT | [Marketplace workspace](#6-ota-workspace-chatgpt) |
| Memasang tanpa NPX atau plugin marketplace | [Alternatif instalasi](#7-alternatif-instalasi) |

**Status versi:** repositori publik memuat source alpha `1.1.0-alpha.1`. CLI dan plugin telah diuji dari paket/marketplace lokal. Instalasi langsung melalui NPX dari GitHub, sinkronisasi marketplace workspace, dan onboarding akun eksternal belum diverifikasi end-to-end. Belum ada rilis publik GitHub, publikasi npm yang terverifikasi, atau listing plugin publik ChatGPT.

## 1. Install lewat ChatGPT

Buka percakapan ChatGPT baru pada akun yang mendukung Skills dan Skill Creator. Salin prompt:

```text
Install skill Kei GitHub dari GitHub:
https://github.com/danakm564-collab/kei-github

Gunakan folder skills/kei-github pada branch main yang telah ditinjau.
Jika Kei GitHub sudah terinstal, verifikasi dan jangan membuat duplikat.
Gunakan Skill Creator untuk memeriksa struktur dan menginstal apabila
didukung. Jika instalasi tidak tersedia, jelaskan batasannya.
Jangan mengubah repositori atau memperluas izin akses.
```

Tunggu konfirmasi instalasi dari ChatGPT, lalu periksa **Plugins > Skills > Installed**. Jika diperlukan, refresh halaman Skills.

Prompt ini meminta host melakukan instalasi, bukan perintah installer bawaan universal. Sebagian akun atau workspace tidak mendukung instalasi skill dari chat/URL. Jangan menganggap pembacaan SKILL.md atau pembuatan draft sebagai instalasi berhasil. Jika host tidak mampu, gunakan Shared Skill bila tersedia.

Setelah skill muncul, pilih atau tag `@Kei GitHub` jika host mendukung pemanggilan tersebut. Lanjutkan [login dan uji pertama](#8-login-dan-uji-pertama).

## 2. Shared Skill di ChatGPT

Untuk tim pada workspace yang mendukung berbagi skill:

**Pemilik skill:**
1. Buka [Skills ChatGPT](https://chatgpt.com/skills), atau Plugins > Skills.
2. Pastikan Kei GitHub berasal dari source universal yang telah ditinjau, bukan salinan berisi data proyek privat.
3. Buka menu opsi Kei GitHub, pilih **Share**.
4. Pilih orang/grup yang diizinkan atau salin tautan berbagi yang dibuat platform.

**Penerima:** buka tautan atau menu **Shared with me / Shared by workspace**, pilih **Install**, kemudian verifikasi nama skill di Installed. Masing-masing pengguna wajib menghubungkan akun GitHub sendiri.

Tautan repositori bukan tautan berbagi skill. Izin berbagi, fitur Skills, dan instalasi penerima tergantung workspace; jangan membagikan detail akun atau data privat ke repositori publik. Lihat [panduan resmi Skills](https://help.openai.com/en/articles/20001066-skills-in-chatgpt).

## 3. Install melalui NPX

Prasyarat: Node.js **22+**, npm, Git, akses jaringan ke GitHub, dan host lokal yang mendukung Agent Skills. Periksa `node --version`, `npm --version`, serta `git --version`.

Dari terminal, setelah meninjau sumber yang dipercaya:

```bash
npx github:danakm564-collab/kei-github#main install
```

Bentuk eksplisit dengan HTTPS dan commit alpha yang telah ditinjau (untuk instalasi reproducible):

```bash
npx --package="git+https://github.com/danakm564-collab/kei-github.git#9e57e9cf0599a1bf045445ea5c215c64124ba155" -- kei-github install
```

Baca prompt konfirmasi npm; jangan menyetujui paket yang tidak dipercaya. Main dapat berubah, jadi pin commit bila memerlukan versi yang tetap. NPX menjalankan executable dari paket GitHub tanpa publikasi registry terlebih dahulu. Untuk memeriksa:

```bash
npx github:danakm564-collab/kei-github#main doctor
```

Instalasi ini memasang skill standalone pada direktori lokal pengguna (`~/.agents/skills/kei-github`), bukan akun ChatGPT web. Jika akses GitHub gagal karena TLS/proxy, perbaiki jaringan atau gunakan checkout terpercaya; jangan mematikan pengecekan TLS. Jalur NPX remote adalah kandidat uji, bukan hasil pengujian live yang telah dikonfirmasi.

## 4. Install melalui npm global

Untuk memakai perintah `kei-github` tanpa menulis NPX setiap kali:

```bash
npm install -g github:danakm564-collab/kei-github#main
kei-github install
kei-github doctor
```

Jika `kei-github` tidak dikenali, pastikan direktori bin global npm ada pada PATH. Ikuti panduan perizinan npm/OS; tidak perlu meningkatkan hak akses secara sembarang.

| Perintah | Fungsi |
|---|---|
| `kei-github doctor` | Memeriksa versi skill dan rollback lokal |
| `kei-github login` | Memulai login GitHub CLI resmi (memerlukan `gh`) |
| `kei-github whoami` | Memeriksa identitas aktual |
| `kei-github repos` | Menampilkan hingga 30 repo terkini yang diizinkan |
| `kei-github status owner/repo` | Membaca branch dan SHA repo pilihan |
| `kei-github update` | Menerapkan bundle versi executable yang sedang dijalankan |
| `kei-github rollback` | Memulihkan versi sebelumnya bila tersedia |
| `kei-github uninstall` | Menghapus skill lokal yang dikelola CLI (termasuk riwayat rollback) |

Perbarui versi CLI yang telah ditinjau sebelum menjalankan update:

```bash
npm install -g github:danakm564-collab/kei-github#main
kei-github update
```

Untuk menghapus kedua instalasi, lakukan `kei-github uninstall` lalu `npm uninstall -g kei-github`. Jangan jalankan uninstall jika ingin mempertahankan riwayat rollback. CLI tidak menghapus plugin host atau kredensial `gh`.

Perintah singkat `npx kei-github install` dari registry npm hanyalah target distribusi masa depan, **belum disarankan** sampai paket dan penerbitnya terverifikasi. Jangan memasang paket registry dengan nama serupa tanpa memeriksa sumber.

## 5. Install plugin di Codex

Pada Codex CLI yang mendukung marketplace:

```bash
codex plugin marketplace add danakm564-collab/kei-github --ref main
codex plugin add kei-github@kei-github-marketplace
codex plugin list --marketplace kei-github-marketplace
```

Alternatif dari checkout lokal yang telah ditinjau:

```bash
git clone https://github.com/danakm564-collab/kei-github.git
cd kei-github
codex plugin marketplace add .
codex plugin add kei-github@kei-github-marketplace
```

Pada klien kompatibel, pilih Kei GitHub di direktori plugin/skill dan mulai sesi baru. Plugin tidak mengotorisasi GitHub secara otomatis. Instalasi marketplace lokal telah diuji; koneksi remote tetap harus diverifikasi. Referensi: [panduan plugin OpenAI](https://developers.openai.com/plugins/build/plugins).

## 6. OTA workspace ChatGPT

Jalur admin, bukan instalasi otomatis melalui perintah chat:

1. Administrator workspace yang berwenang membuka **Admin > Plugins > Add > Import marketplace**.
2. Isi Source dengan `https://github.com/danakm564-collab/kei-github`.
3. Kosongkan Path untuk marketplace pada root; untuk pilot gunakan commit SHA yang telah ditinjau, bukan branch pengembangan yang belum diperiksa.
4. Tinjau hasil impor dan batasi akses ke pengguna pilot yang diizinkan.
5. Setelah validasi dan persetujuan rilis, admin dapat memilih branch rilis yang terkontrol dan memeriksa sinkronisasi harian atau **Sync now**.

Pengguna akhir menginstal dari workspace tanpa ZIP manual. Dukungan bergantung izin admin dan jenis workspace. Marketplace publik di luar workspace memerlukan proses pengajuan dan persetujuan platform terpisah. Baca [panduan resmi impor GitHub](https://learn.chatgpt.com/docs/enterprise/plugin-management) dan [runbook deployment distributor](distribution.md).

## 7. Alternatif instalasi

Jika sudah memiliki GitHub CLI yang mendukung fitur preview `gh skill install`, periksa `gh skill install --help` dahulu. Gunakan source skill yang spesifik untuk menghindari duplikat:

```bash
gh skill install danakm564-collab/kei-github skills/kei-github --agent codex --scope user --pin 9e57e9cf0599a1bf045445ea5c215c64124ba155
```

Jika fitur tersebut tidak tersedia, clone sumber terpercaya dan gunakan CLI bawaan dengan Node 22+:

```bash
git clone https://github.com/danakm564-collab/kei-github.git
cd kei-github
git checkout 9e57e9cf0599a1bf045445ea5c215c64124ba155
node bin/kei-github.mjs install
node bin/kei-github.mjs doctor
```

Alternatif salin folder manual ke `~/.agents/skills/kei-github` hanya jika target belum ada; ikuti [README](../README.md#installation). Jika sudah ada skill dari installer lain, tinjau dan hapus melalui mekanisme host yang sesuai sebelum menggantinya. Installer Kei menolak menimpa skill yang tidak dikelola atau dimodifikasi.

## 8. Login dan uji pertama

Untuk ChatGPT, hubungkan GitHub melalui integrasi resmi host, pilih repositori yang diizinkan, dan jangan menempelkan password/token/kode autentikasi dalam chat.

Untuk terminal dengan GitHub CLI:

```bash
kei-github login
kei-github whoami
```

Jika hanya memakai NPX, gunakan `gh auth login` pada terminal dan verifikasi `gh auth status`. Login tetap membutuhkan persetujuan pengguna; skill tidak dapat memperluas akses.

Contoh prompt baca-saja:

```text
@Kei GitHub tampilkan repositori yang dapat saya akses, verifikasi
identitas GitHub dan jangan mengubah kode, Issue, branch atau PR apa pun.
```

Ganti `@Kei GitHub` dengan `$kei-github` pada host yang menggunakan sintaks tersebut. Jika konteks proyek belum tersedia, pilih `owner/repo` sendiri. Shared Command Center bersifat opsional dan harus milik tim yang berwenang. Jika autentikasi gagal atau skill tidak terdeteksi, laporkan kendala tanpa mengklaim berhasil.

## Referensi

- [npm exec / npx](https://docs.npmjs.com/cli/v12/commands/npm-exec/)
- [npm install dari GitHub](https://docs.npmjs.com/cli/install/)
- [GitHub CLI skill install](https://cli.github.com/manual/gh_skill_install)
- [ChatGPT Skills](https://help.openai.com/en/articles/20001066-skills-in-chatgpt)
- [Distribusi dan rollback maintainer](distribution.md)
