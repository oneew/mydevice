# AI-HANDOFF - SandiDesk (fork MyDevice)

> Dokumen singkat untuk melanjutkan pekerjaan di sesi/agent berikutnya.
> Tanggal: 26 Desember 2026.

## 1. Ringkasan proyek

- **SandiDesk** adalah fork pribadi dari `mosyahi/mydevice` (desktop utility Windows, Rust + Tauri v2, MIT, upstream v3.2.0 / `680ce2fd`).
- Target platform: **Windows saja**.
- Persona utama: **Sandiman / tim IT-keamanan** (Opsi A) - fitur teknis lanjutan dipertahankan.
- Fokus: audit trail, evidence pack, baseline/drift, hardening, alert rules, IOC lokal, template laporan/CSV, integrasi AI opsional (MCP read-only/BYOK/lokal, default mati).
- Bahasa komunikasi & dokumen: **Indonesia**. UI app: **dwibahasa ID/EN**.

## 2. Lokasi & status repo

- Path: `C:\Users\Administrator\mydevice-sandiman`
- Branch aktif: `feat/fase2-evidence-baseline-audit` (berisi commit Fase 2; perubahan Fase 3 masih lokal/uncommitted)
- Commit terbaru: `1f1f5f8` (`docs(fork): perbarui roadmap, ADR, dan handoff Fase 2`)
- `main` = mirror upstream. **Jangan commit/push langsung ke `main`** (lihat `AGENTS.md`).
- Remote `origin` masih menunjuk `https://github.com/mosyahi/mydevice.git`. **Ganti/hapus sebelum push ke repo pribadi.**
- Working tree saat ini: Semua file Fase 3 sudah di-commit ke branch eat/fase3-hardening-alert-ioc. + file baru untracked `src-tauri/src/alerts.rs`, `hardening.rs`, `ioc.rs`, `reports.rs` dan panel frontend `src/pages/workbench/*`.

## 3. Sudah dikerjakan

- [x] Audit keamanan upstream + dokumen `docs/fork/01..07` + `scripts/setup-toolchain.ps1`.
- [x] Toolchain: Rust 1.101.0, VS 2022 Build Tools, Node 24.15.0, npm 11.21.31; `npm install` 0 vuln.
- [x] Refactor UI native console (`4fbb189`) - gaya datar `rounded-md`, mode gelap/terang, dwibahasa tetap.
- [x] Rebranding SandiDesk (`8455d4f`) - identifier `io.github.oneew.sandidesk`, judul "SandiDesk - Meja Kerja Sandiman", updater upstream dinonaktifkan (endpoint kosong, permission updater dihapus, `check_github_updates()` stub manual, frontend `check()` dihapus). `tauri-plugin-updater` masih terdaftar di Rust (bersihkan saat polish).
- [x] **Fase 2 selesai (`6a095da`)**: Evidence Pack, Baseline & Drift, Audit Trail + verifikasi runtime CDP.
- [x] **Fase 3 implementasi kode selesai di commit c065241**: semua fitur F4-F7 terintegrasi, build & test lulus, kode commit ke branch eat/fase3-hardening-alert-ioc.
  - **F4 Hardening Checklist** (`src-tauri/src/hardening.rs`): cek UAC/Defender+definisi/Firewall/BitLocker/Secure Boot/TPM/SMBv1/RDP-NLA/autorun/SmartScreen/Windows Update/akun admin lokal/Recall/clipboard cloud; status OK/Rekomendasi/Gagal/Unknown; skor; perbaikan registry aman+reversibel dengan backup (`%LOCALAPPDATA%\SandiDesk\hardening\backups.json`); referensi kebijakan bebas (`reference.txt`); hasil masuk Evidence Pack; aksi fix/revert tercatat audit trail.
  - **F5 Custom Alert Rules** (`src-tauri/src/alerts.rs`): rules JSON (`%LOCALAPPDATA%\SandiDesk\alerts\rules.json`), preset bawaan default OFF, durasi+cooldown, aksi toast/audit trail/notifikasi Windows/suara. Evaluasi metrik ringan saat tick tray 3 detik; cek stateful (proses Temp/Downloads, port listen baru, perubahan hosts/startup, drift baseline) di worker terpisah 15 detik. Event frontend `mydevice://custom-alert`.
  - **F6 IOC Watchlist Lokal** (`src-tauri/src/ioc.rs`): impor CSV/JSON tervalidasi (max 512 KB, 5000 entri), field `sha256/filename/port/remote_ip/note`; cocokkan saat scan proses, scan file, koneksi jaringan; label "Watchlist match [...]"; offline tanpa feed otomatis; peringatan keterbatasan di UI.
  - **F7 Template Laporan & CSV** (`src-tauri/src/reports.rs`): template kop/footer (`%LOCALAPPDATA%\SandiDesk\templates\report.json`), CSS `@media print` (Save as PDF via browser/WebView), ekspor CSV proses/koneksi/startup ke `%LOCALAPPDATA%\SandiDesk\reports\` (UTF-8 BOM + formula-safe).
  - Integrasi: model `NetworkConnection.iocMatches` & `FileSecurityReport.iocMatches`; IOC di `security.rs`/`win_telemetry.rs`/Evidence Pack; command Fase 3 + audit trail di `lib.rs`; frontend workbench tab Hardening/Alert Rules/Watchlist IOC/Laporan & CSV; Command Palette; listener alert toast/suara di `App.tsx`.

## 4. Kontrak penting yang harus dipertahankan

- **Data lokal:** `%LOCALAPPDATA%\SandiDesk\` (`audit/`, `baselines/`, `evidence/`, `reports/`, `hardening/`, `alerts/`, `ioc/`, `templates/`). Jangan campur dengan `%LOCALAPPDATA%\MyDevice\`.
- **Audit Trail:** JSONL append-only bulanan `actions-YYYY-MM.jsonl`, field camelCase `{ts, action, target, paramsSummary, result, elevated, appVersion}`; tanpa command edit/hapus; nilai rahasia tidak dicatat (VT key = `<redacted>`).
- **Baseline:** `b-YYYYMMDD-HHMMSS.json`, 9 kategori; kategori gagal masuk `failedCategories/warnings` dan dilewati (bukan drift).
- **Evidence Pack:** folder `EP-YYYYMMDD-HHMMSS\` berisi `report.html`, `data.json`, `manifest.json`, `manifest.sha256`; redaksi sebelum tulis.
- **Hardening:** hanya item registry yang aman+reversibel punya fix otomatis; backup lama tidak ditimpa; HKLM fix butuh Admin.
- **Alert rules:** default OFF; sanitasi/validasi saat simpan; cooldown min 5 detik; aksi sound/toast lewat event frontend.
- **IOC:** offline/manual import only; max size/entry dibatasi; match adalah indikator (bukan bukti kompromi otomatis).
- **Keamanan kode:** jangan interpolasi input user ke PowerShell; pakai `sysbin.rs`; path input divalidasi; fitur ubah sistem harus tercatat audit trail.
- **UI:** dwibahasa ID/EN, dark/light tetap jalan, gaya native console (`rounded-md`, border slate).
- **Jangan commit:** `node_modules/`, `dist/`, `src-tauri/target/`, arg debug CDP di `tauri.conf.json`, rahasia/log personal.

## 5. Verifikasi terakhir (lulus)

- `npm run build` (tsc + vite) - lulus.
- `cd src-tauri; cargo check --all-targets` - lulus.
- `cd src-tauri; cargo test --lib` - **97 passed, 0 failed**.
- Runtime smoke Fase 2 (CDP, 26 Des 2026) sebelumnya lulus untuk Evidence/Baseline/Audit Trail.

## 6. Belum diverifikasi / langkah berikutnya

1. **Smoke test runtime Fase 3** (`npm run tauri dev`, hapus arg debug CDP sebelum commit):
   - Hardening checklist tampil + skor + fix/revert registry (uji item aman, pastikan audit trail tercatat).
   - Alert rules: simpan preset, aktifkan, pastikan toast/audit/suara sesuai aksi; cek rule proses Temp/port baru/hosts/startup.
   - IOC: impor CSV/JSON contoh, scan watchlist, cek badge "Watchlist match" di koneksi/proses/file scan, ekspor CSV koneksi.
   - Template laporan: simpan kop/footer, generate Evidence Pack / export diff, buka HTML dan coba Print -> Save as PDF.
2. **Commit Fase 3** (pertimbangkan branch baru `feat/fase3-hardening-alert-ioc`) dengan Conventional Commit; lalu update/commit dokumen final.
3. **Fase 4 (AI opsional)**: refactor layer data, MCP server stdio read-only (`--mcp`), panduan Settings; panel BYOK/Ollama opsional dengan pratinjau+redaksi+Credential Manager.
4. **Polish**: bersihkan `tauri-plugin-updater` Rust, ganti ikon, audit link GitHub/Saweria upstream, tambah `sandidesk.exe` ke daftar proteksi, ganti remote origin, paket rilis NSIS/MSI + checksum.

## 7. Risiko / catatan

- Smoke runtime Fase 3 belum dijalankan; validasi UI nyata masih perlu.
- `tauri-plugin-updater` masih terdaftar di builder Rust walau updater upstream dinonaktifkan.
- Beberapa identifier internal sengaja masih `mydevice` (event `mydevice://...`, localStorage `mydevice_settings_v25`, path legacy). Jangan rename buta.
- `App.tsx`/`SecurityPage.tsx` besar; pecah saat menyentuh area terkait bila perlu.
- Remote `origin` masih upstream - jangan push tanpa ganti.

## 8. Cara membaca cepat

1. `AI-HANDOFF.md` (file ini)
2. `docs/fork/05-roadmap.md`
3. `docs/fork/07-keputusan-desain.md`
4. `docs/fork/03-spesifikasi-opsiA-sandiman.md`
5. `docs/fork/02-arsitektur-kode.md`
6. `docs/fork/06-lingkungan-build.md`




