# AI-HANDOFF — MyDevice Sandiman Fork

> **Baca file ini pertama kali** jika kamu AI / sesi baru yang melanjutkan proyek ini.
> Terakhir diperbarui: 2026-12-26 (sesi awal, branch `docs/sandiman-foundation`).

## 1. Siapa user & tujuannya

- User: orang Indonesia, bekerja sebagai **sandiman** (bidang persandian / keamanan informasi). Bahasa komunikasi: **Indonesia**.
- Kuota/token harian user terbatas → dokumen ini + `docs/fork/*` adalah **sumber kebenaran** agar pekerjaan bisa dilanjutkan sesi berikutnya tanpa mengulang konteks.
- Tujuan: **fork pribadi** dari `mosyahi/mydevice` (MIT) untuk **Windows**, fokus **Opsi A: persona Sandiman / tim IT-keamanan**.
- Visi tambahan: menjadikan aplikasi ini "rumah" untuk semua kerjaan sandiman di PC, plus **integrasi opsional ke AI** (opencode / Claude / ChatGPT / local LLM) — lihat `docs/fork/04-integrasi-ai.md`.

## 2. Keputusan yang sudah dikunci

| Topik | Keputusan |
|---|---|
| Fork / upstream | Fork pribadi, bukan PR ke upstream |
| Platform | Windows saja |
| Persona | Opsi A — sandiman / tim IT-keamanan |
| AI | Opt-in, offline-first, BYOK / MCP lokal, tanpa telemetry |
| Lisensi | Tetap MIT, pertahankan atribusi upstream |
| Belum diputuskan | nama produk final, identifier Tauri, endpoint updater, rebranding |

Detail ADR: `docs/fork/07-keputusan-desain.md`.

## 3. Lokasi & status repo

- Lokasi: `C:\Users\Administrator\mydevice-sandiman`
- Basis: upstream **v3.2.0**, commit `680ce2fd31c5d67e44d235931753666fb4e7dc5f` (20 Des 2026)
- Branch aktif: `docs/sandiman-foundation`
- `main` = mirror upstream (belum diubah). **Jangan commit/push langsung ke `main`** (lihat `AGENTS.md`).
- Remote `origin` masih menunjuk `https://github.com/mosyahi/mydevice.git`. **Ganti/hapus** sebelum membuat repo pribadi.

## 4. Sudah dikerjakan

- [x] Audit keamanan upstream (statis, clone penuh) → `docs/fork/01-audit-keamanan-upstream.md`
- [x] Peta arsitektur kode → `docs/fork/02-arsitektur-kode.md`
- [x] Spesifikasi fitur Opsi A → `docs/fork/03-spesifikasi-opsiA-sandiman.md`
- [x] Desain integrasi AI → `docs/fork/04-integrasi-ai.md`
- [x] Roadmap → `docs/fork/05-roadmap.md`
- [x] Panduan lingkungan build + skrip `scripts/setup-toolchain.ps1` → `docs/fork/06-lingkungan-build.md`
- [x] Dokumen keputusan → `docs/fork/07-keputusan-desain.md`

## 5. Langkah berikutnya (urutan)

1. **Verifikasi lingkungan**: jalankan `scripts/setup-toolchain.ps1` (Rust + MSVC Build Tools), lalu `npm install`, `npm run build`, `cd src-tauri && cargo check --all-targets && cargo test --lib`.
2. **Jalankan baseline app**: `npm run tauri dev`; cek fitur yang sudah ada sebelum mengubah.
3. **Fase 2** (lihat roadmap): Evidence Pack, Baseline Snapshot & Diff, Audit Trail lokal.
4. **Fase 3**: Hardening Checklist, Custom Alert Rules, IOC Watchlist.
5. **Fase 4**: MCP server lokal → BYOK AI assistant.

## 6. Aturan penting (jangan dilanggar)

- Ikuti `AGENTS.md` upstream: branch per perubahan, Conventional Commits, merge ke `main` hanya setelah verifikasi.
- **Offline-first, zero telemetry**: jangan tambah koneksi keluar selain yang sudah ada (GitHub update/stats, VirusTotal opsional) atau yang diminta eksplisit user (BYOK AI / MCP lokal).
- Semua fitur yang mengubah sistem: prefer reversibel, validasi input ketat, path absolut `System32` via `sysbin.rs`, **jangan interpolasi input user ke skrip PowerShell** (pakai `run_hidden_powershell_with_stdin`).
- Jangan commit API key/secret. API key disimpan di Windows Credential Manager via `cred_store.rs`.
- Perubahan frontend harus lolos `npm run build` (tsc + vite); Rust harus lolos `cargo check --all-targets` dan `cargo test --lib`.
- UI dwibahasa (ID/EN): backend `src-tauri/src/i18n.rs`, frontend `src/utils/i18n.ts` — fitur baru wajib punya string keduanya.
- Setelah fitur selesai, perbarui dokumen di `docs/fork/` bila ada keputusan baru.

## 7. Cara membaca cepat

1. `AI-HANDOFF.md` (file ini)
2. `docs/fork/00-ringkasan-proyek.md`
3. `docs/fork/03-spesifikasi-opsiA-sandiman.md` + `docs/fork/05-roadmap.md`
4. `docs/fork/02-arsitektur-kode.md` saat mulai ngoding
5. `docs/fork/06-lingkungan-build.md` untuk build/test

## 8. Catatan risiko / utang teknis

- **Updater**: `tauri.conf.json` mengarah ke repo `mosyahi/mydevice` dengan pubkey upstream. Untuk fork pribadi putuskan: nonaktifkan atau ganti endpoint + key sendiri sebelum rilis. Lihat ADR.
- **Identifier** `com.mosyahi.mydevice` bentrok dengan versi upstream jika terinstal bersamaan; pertimbangkan ganti saat rebranding.
- Repo upstream masih muda (dibuat 5 Des 2026) — tetap build dari source, jangan asal pakai binary rilis.
- Beberapa fitur masih memakai PowerShell (walau sebagian besar telemetry sudah native Win32/PDH) — kandidat hardening jangka panjang.
