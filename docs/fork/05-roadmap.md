# 05 - Roadmap

Status per 26 Desember 2026 (diperbarui setelah implementasi Fase 3 di working tree). Centang saat selesai; tambahkan catatan tanggal.

## Fase 0 - Fondasi (? selesai 26 Des 2026)

- [x] Audit keamanan upstream & keputusan memakai basis `mosyahi/mydevice` v3.2.0
- [x] Fork lokal di `C:\Users\Administrator\mydevice-sandiman`
- [x] Dokumen di `docs/fork/` + `AI-HANDOFF.md`
- [x] Skrip toolchain `scripts/setup-toolchain.ps1`
- [x] Keputusan: fork pribadi, Windows, Opsi A (Sandiman)

## Fase 1 - Verifikasi lingkungan & baseline (? selesai; sisa item di bawah)

- [x] Install toolchain: `scripts/setup-toolchain.ps1` (rustc 1.101.0, cargo 1.101.0, VS 2022 Build Tools VCTools) - 26 Des 2026
- [x] `npm install` (0 vulnerability)
- [x] `npm run build` (tsc + vite) sukses
- [x] `cd src-tauri; cargo check --all-targets` sukses (1m 30s)
- [x] `cargo test --lib` sukses - **56 passed, 0 failed** (1m 16s; menjadi 73 setelah Fase 2)
- [x] **Refactor UI native console** (branch `refactor/ui-native-console`, commit `4fbb189`) - lihat `AI-HANDOFF.md`
- [x] `npm run tauri dev` - aplikasi jalan, window utama terbuka & dashboard memuat data live (26 Des 2026); screenshot: `%LOCALAPPDATA%\Temp\opencode\ui-dark.png`
- [x] Putuskan & catat di ADR: nama produk, identifier Tauri, kebijakan updater - ADR D7, commit `8455d4f`
- [ ] Cek manual UI: mode terang (Settings), halaman Security/Storage/Tools/Health, tray, dwibahasa ID/EN
- [ ] Ganti remote `origin` ke repo pribadi (atau hapus)

## Fase 2 - Inti Sandiman (P0) (? selesai 26 Des 2026, commit `6a095da`)

- [x] **F3 Audit Trail lokal** - modul `audit_log.rs`, JSONL per bulan di `%LOCALAPPDATA%\SandiDesk\audit\`, integrasi ke command aksi, panel riwayat + ekspor CSV/JSON
- [x] **F1 Evidence Pack** - bundel folder `EP-YYYYMMDD-HHMMSS\`: `report.html` + `data.json` + `manifest.json` + `manifest.sha256`; redaksi hostname/username/serial/IP-MAC sebelum ditulis; metadata pemeriksa (kasus, pemeriksa, instansi, catatan)
- [x] **F2 Baseline Snapshot & Diff** - 9 kategori, simpan/bandingkan dengan kondisi live atau baseline lain, ekspor HTML/JSON, badge drift, kategori gagal dilewati (bukan drift)
- [x] Test unit + `npm run build` + `cargo check --all-targets` + `cargo test --lib` - **73 passed, 0 failed**
- [x] Verifikasi runtime `tauri dev` (CDP): Evidence Pack + redaksi + hash manifest, buat baseline + diff + ekspor, Audit Trail UI + ekspor CSV/JSON
- [x] Update dokumen fork + `AI-HANDOFF.md`

## Fase 3 - Hardening & deteksi (P1) (? implementasi kode selesai di working tree, 26 Des 2026; belum commit / smoke runtime penuh)

- [x] **F4 Hardening Checklist** - `hardening.rs`: cek UAC/Defender/Firewall/BitLocker/Secure Boot/TPM/SMBv1/RDP-NLA/autorun/SmartScreen/Windows Update/admin lokal/Recall/clipboard cloud; status OK/Rekomendasi/Gagal/Unknown; skor; perbaikan registry aman+reversibel (backup) + audit trail; referensi kebijakan; masuk Evidence Pack.
- [x] **F5 Custom Alert Rules** - `alerts.rs`: aturan JSON di `%LOCALAPPDATA%\SandiDesk\alerts\rules.json`, preset default OFF, durasi+cooldown, aksi toast/audit/notifikasi Windows/suara; evaluasi metrik di loop 3 detik + worker stateful 15 detik; event `mydevice://custom-alert`.
- [x] **F6 IOC Watchlist Lokal** - `ioc.rs`: impor CSV/JSON tervalidasi (max 512 KB/5000 entri), cocokkan hash/filename/port/IP saat scan proses-file-koneksi, label "Watchlist match", offline tanpa feed otomatis.
- [x] **F7 Template laporan & CSV** - `reports.rs`: template kop/footer lokal, CSS `@media print` (Save as PDF via browser/WebView), ekspor CSV proses/koneksi/startup (BOM + formula-safe).
- [x] `npm run build` lulus; `cargo check --all-targets` lulus; `cargo test --lib` **97 passed, 0 failed**.
- [ ] Smoke test runtime `tauri dev` (fix/revert hardening, trigger alert nyata, impor/pindai IOC, ekspor CSV, print PDF) + bersihkan arg debug CDP.
- [ ] Commit kode Fase 3 + update dokumen/handoff final.

## Fase 4 - Integrasi AI (P1/P2)

- [ ] Refactor layer data agar bisa dipakai di luar Tauri runtime
- [ ] **MCP server stdio (`--mcp`)** - tools read-only (snapshot, proses, koneksi, audit, baseline, audit trail)
- [ ] Panduan koneksi di Settings + contoh config opencode / Claude Desktop
- [ ] (Opsional) **Panel Assistant BYOK / Ollama** - preview + redaksi + simpan key di Credential Manager + audit event
- [ ] (Opsional) Local HTTP API `127.0.0.1` dengan token

## Fase 5 - Polish & rilis (P2)

- [x] Rebranding nama & identifier (SandiDesk, `io.github.oneew.sandidesk`) - commit `8455d4f`; ikon masih upstream
- [x] Kebijakan updater fork: nonaktifkan updater upstream (pembaruan manual) - ADR D7, commit `8455d4f`
- [ ] Bersihkan `tauri-plugin-updater` yang tidak terpakai + ganti ikon + audit link/statistik upstream
- [ ] Utilitas tambahan F8 (hash calculator, encode/decode, inventaris host)
- [ ] Review keamanan diff fork, `cargo audit`, `npm audit`
- [ ] Paket rilis pribadi (NSIS/MSI) + checksum

## Ide masa depan (backlog)

- Dukungan multi-PC via ekspor/impor Evidence Pack (tanpa jaringan)
- Template checklist sesuai kebijakan instansi (user-defined)
- Migrasi sisa PowerShell ke native Win32
- Mode "laporan dinas" dengan format kop surat
- Dukungan bahasa tambahan bila perlu
