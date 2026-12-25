# Pasang Kei GitHub tanpa ZIP

[![Install Kei GitHub](install-button.svg)](#skill-mandiri)

## Skill mandiri

**Pilihan cepat untuk Codex.** Gunakan Node.js 22+ dan npm. Salin perintah ini di terminal pengguna tujuan. Versi ini terkunci pada commit yang diuji. Tidak perlu login npm atau GitHub untuk mengunduh sumber publik.

```sh
npx https://codeload.github.com/danakm564-collab/kei-github/tar.gz/5745734abd9d393d3430ce144991cfdae66133a3 install
```

Buka sesi Codex baru dan cari `$kei-github`. Untuk memeriksa versi dan integritas file lokal, jalankan perintah ini.

```sh
npx https://codeload.github.com/danakm564-collab/kei-github/tar.gz/5745734abd9d393d3430ce144991cfdae66133a3 doctor
```

Lokasi instalasi adalah `~/.agents/skills/kei-github`. Ganti `doctor` dengan `uninstall` untuk melepasnya. Untuk pembaruan, gunakan URL commit baru yang telah diperiksa dengan `update`. Gunakan `rollback` untuk kembali satu versi.

## Pilih platform

| Tujuan | Mulai dari sini |
| --- | --- |
| [Codex CLI](#codex-cli) | Satu perintah di terminal komputer pengguna |
| [ChatGPT](#chatgpt) | Impor sekali per workspace oleh admin |
| [Skill mandiri](#skill-mandiri) | Node.js 22+ dan npm, tanpa marketplace |

Gunakan satu jalur per perangkat agar skill tidak muncul dua kali. Setiap pengguna menghubungkan akun GitHub sendiri. Cek sumber sebelum menjalankan kode. Perintah marketplace di bawah mengikuti branch yang dapat berubah.

## Codex CLI

Gunakan jalur plugin ini hanya jika belum memasang skill mandiri.

Dengan Codex CLI yang mendukung plugin, Git, Node.js 22+ dan npm, salin perintah ini.

```sh
npx github:danakm564-collab/kei-github#fix/portable-install auto --track
```

Perintah mengambil CLI uji dari branch pengembangan. Plugin mengikuti `main`. Jika Codex tidak ditemukan, CLI menampilkan panduan impor ChatGPT dan status `installed: false`. Jika sudah ada marketplace atau skill mandiri, periksa instalasi lama sebelum beralih. Tanpa Node.js, gunakan dua baris ini sebagai alternatif.

```sh
codex plugin marketplace add https://github.com/danakm564-collab/kei-github.git --ref main
codex plugin add kei-github@kei-github-marketplace
```

Periksa hasil dengan `codex plugin list --marketplace kei-github-marketplace --json`. Cari `installed` dan `enabled` bernilai `true`. Mulai sesi baru.

### Pembaruan saat membuka Codex

Gunakan perintah berikut setiap kali membuka Codex bila ingin menyinkronkan plugin dahulu. Perintah ini mengikuti ref yang sudah didaftarkan. Commit yang dikunci tetap terkunci. Jika sinkronisasi gagal, buka `codex` biasa untuk menggunakan versi lokal yang masih tersedia.

```sh
npx github:danakm564-collab/kei-github#fix/portable-install start
```

Ganti `start` dengan `sync` untuk memperbarui tanpa membuka sesi. Untuk melepas plugin, gunakan `codex plugin remove kei-github@kei-github-marketplace`.

## ChatGPT

1. [Buka Plugins](https://chatgpt.com/plugins) dan cari **Kei GitHub** di workspace. Jika tersedia, pilih Install.
2. Jika belum tersedia, admin dengan fitur impor membuka **Admin → Plugins → Add → Import marketplace**. Isi formulir berikut.

| Kolom | Nilai |
| --- | --- |
| Source | `https://github.com/danakm564-collab/kei-github` |
| Path | Biarkan kosong |
| Branch, tag, or commit | `main` untuk sinkronisasi harian atau SHA yang telah ditinjau untuk mengunci versi |

3. Admin meninjau hasil impor lalu mengizinkan kelompok pengguna yang dituju. Pengguna lain membuka Plugins di workspace tersebut dan memasang Kei GitHub. Ulangi impor di workspace berbeda jika diperlukan.
4. Jika akun pribadi tidak memiliki menu impor atau akses ke plugin bersama, gunakan Codex CLI sambil menunggu ketersediaan direktori publik. Memasang di terminal tidak mengubah pengaturan akun ChatGPT.

[Panduan impor OpenAI](https://learn.chatgpt.com/docs/enterprise/plugin-management)

## Uji di akun kedua

Mulai percakapan baru, pilih Kei GitHub, lalu minta “Tunjukkan akun GitHub yang terhubung dan repositori yang bisa saya akses tanpa mengubah apa pun.” Pastikan akun yang muncul benar. Jika koneksi belum tersedia, hubungkan GitHub melalui pengaturan aplikasi di akun tersebut. Jangan kirim token di chat.
