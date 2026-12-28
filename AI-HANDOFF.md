# AI-HANDOFF - SandiDesk (fork MyDevice)

> Dokumen singkat untuk melanjutkan pekerjaan di sesi/agent berikutnya.
> Tanggal: 28 Desember 2026.

## 1. Ringkasan proyek

- **SandiDesk** adalah fork pribadi dari `mosyahi/mydevice` (desktop utility Windows, Rust + Tauri v2, MIT, upstream v3.2.0 / `680ce2fd`).
- Target platform: **Windows saja**.
- Persona utama: **Sandiman / tim IT-keamanan** (Opsi A) - fitur teknis lanjutan dipertahankan.
- Fokus: audit trail, evidence pack, baseline/drift, hardening, alert rules + riwayat, IOC lokal, template laporan/CSV, snapshot folder, backup/restore data lokal, riwayat USB manual, status + tanda tangan startup. AI/MCP/Google Drive dilewati (offline-first / zero telemetry).
- Bahasa komunikasi & dokumen: **Indonesia**. UI app: **dwibahasa ID/EN**.

## 2. Lokasi & status repo

- Path: `C:\Users\Administrator\mydevice-sandiman`
- Branch aktif: `feat/fase2-evidence-baseline-audit` (dipakai untuk Fase 2, Fase 3, dan Fase 3.5)
- Commit terbaru: `042ca41` (`style(ui): simplify SandiDesk color palette to single cyan accent`)
- Commit sebelumnya: `da7b2a1` (docs handoff), `694567f` (`feat(release): add combined incident report and SandiDesk release polish`), `545bdae` (docs), `1703747` (Fase 3.5), `c065241` (Fase 3), `6a095da` (Fase 2)
- `main` = mirror upstream. **Jangan commit/push langsung ke `main`** (lihat `AGENTS.md`); merge lewat Pull Request.
- Remote `origin` = `https://github.com/oneew/mydevice.git`; branch `feat/fase2-evidence-baseline-audit` sudah di-push ke sana.
- Working tree bersih setelah commit `042ca41`; build installer final dijalankan ulang agar memuat palet warna baru.

## 3. Sudah dikerjakan

- [x] Audit keamanan upstream + dokumen `docs/fork/01..07` + `scripts/setup-toolchain.ps1`.
- [x] Toolchain: Rust 1.101.0, VS 2022 Build Tools, Node 24.15.0, npm 11.21.31; `npm install` 0 vuln.
- [x] Refactor UI native console (`4fbb189`) - gaya datar `rounded-md`, mode gelap/terang, dwibahasa tetap.
- [x] Rebranding SandiDesk (`8455d4f`) - identifier `io.github.oneew.sandidesk`, judul "SandiDesk - Meja Kerja Sandiman", updater upstream dinonaktifkan (endpoint kosong, permission updater dihapus, `check_github_updates()` stub manual, frontend `check()` dihapus). `tauri-plugin-updater` masih terdaftar di Rust (bersihkan saat polish).
- [x] **Fase 2 selesai (`6a095da`)**: Evidence Pack, Baseline & Drift, Audit Trail + verifikasi runtime CDP.
- [x] **Fase 3 selesai (`c065241`)**:
  - **F4 Hardening Checklist** (`src-tauri/src/hardening.rs`): cek UAC/Defender+definisi/Firewall/BitLocker/Secure Boot/TPM/SMBv1/RDP-NLA/autorun/SmartScreen/Windows Update/akun admin lokal/Recall/clipboard cloud; status OK/Rekomendasi/Gagal/Unknown; skor; perbaikan registry aman+reversibel dengan backup (`%LOCALAPPDATA%\SandiDesk\hardening\backups.json`); referensi kebijakan bebas (`reference.txt`); hasil masuk Evidence Pack; aksi fix/revert tercatat audit trail.
  - **F5 Custom Alert Rules** (`src-tauri/src/alerts.rs`): rules JSON (`%LOCALAPPDATA%\SandiDesk\alerts\rules.json`), preset bawaan default OFF, durasi+cooldown, aksi toast/audit trail/notifikasi Windows/suara. Evaluasi metrik ringan saat tick tray 3 detik; cek stateful (proses Temp/Downloads, port listen baru, perubahan hosts/startup, drift baseline) di worker terpisah 15 detik. Event frontend `mydevice://custom-alert`.
  - **F6 IOC Watchlist Lokal** (`src-tauri/src/ioc.rs`): impor CSV/JSON tervalidasi (max 512 KB, 5000 entri), field `sha256/filename/port/remote_ip/note`; cocokkan saat scan proses, scan file, koneksi jaringan; label "Watchlist match [...]"; offline tanpa feed otomatis; peringatan keterbatasan di UI.
  - **F7 Template Laporan & CSV** (`src-tauri/src/reports.rs`): template kop/footer (`%LOCALAPPDATA%\SandiDesk\templates\report.json`), CSS `@media print`, ekspor CSV proses/koneksi/startup ke `%LOCALAPPDATA%\SandiDesk\reports\` (UTF-8 BOM + formula-safe).
- [x] **Fase 3.5 - Nilai tambah Sandiman (`1703747`, 27 Des 2026)**:
  - **R8 Scan Folder (Snapshot + Diff)** (`folder_scan.rs`, `FolderPanel.tsx`): pilih folder manual, hash SHA-256 rekursif (symlink dilewati, maks 5000 file, 64 MB/file, depth 12), snapshot di `%LOCALAPPDATA%\SandiDesk\folders\snapshots.json` (maks 50 folder; scan ulang folder sama mengganti snapshot). "Bandingkan Sekarang" memindai ulang live tanpa mengubah snapshot → daftar file baru/diubah/dihapus + peringatan batas. **Tidak** dicampur ke Watchlist IOC.
  - **R9 Riwayat Alert** (`alerts.rs`, `AlertsPanel.tsx`): setiap alert terpicu ditulis ke `alerts\events.jsonl` (JSONL, maks 500 entri, dipangkas otomatis); command `get_alert_history` / `clear_alert_history`; kartu riwayat dengan refresh/hapus di tab Aturan Alert.
  - **R10 Backup & Restore** (`backup.rs`, `ReportsPanel.tsx`): bundel JSON di `%LOCALAPPDATA%\SandiDesk\backups\sandidesk-backup-*.json` berisi `audit/`, `baselines/`, `templates/`, `alerts/`, `ioc/`, `hardening/`, `folders/` (hanya ekstensi json/jsonl/txt/md; maks 200 file, 5 MB/file, 25 MB total). Restore: validasi path ketat (tanpa `..`/absolut/backslash), backup pengaman `pre-restore-*.json` otomatis, file audit yang sudah ada **tidak** ditimpa. API key VirusTotal (Credential Manager) & evidence/reports tidak ikut.
  - **R11 Status + Tanda Tangan Startup** (`models.rs`, `security.rs`, `SecurityPage.tsx`, `reports.rs`): `StartupItem` + field `enabled` (default true untuk baseline lama), `signatureStatus`, `publisher`; item nonaktif tidak lagi disembunyikan; verifikasi Authenticode batch via PowerShell stdin dengan cache (`startup_command_target` + `apply_startup_signatures`, cache 500 path; gagal → `Unavailable`). Kolom baru di tabel Startup & CSV startup (`enabled`, `signatureStatus`, `publisher`). Hash startup alert & nilai baseline menyertakan status enabled (baseline lama perlu snapshot ulang agar tidak dianggap drift).
  - **R12 Riwayat Perangkat USB (manual, read-only)** (`usb.rs`, `UsbPanel.tsx`): membaca registry `HKLM\SYSTEM\CurrentControlSet\Enum\USBSTOR` dan `...\Enum\USB`; nama perangkat dibersihkan dari `@xxx.inf,%key%;Nama`; hasil disimpan ke `%LOCALAPPDATA%\SandiDesk\reports\SandiDesk-USB-History-*.json` + audit trail `usb.history.scan`; tanpa timestamp (registry tidak menyimpan waktu andal); tanpa pemantauan latar belakang.
  - **Lokalisasi tab workbench ID**: Paket Bukti, Baseline & Perubahan, Jejak Audit, Pengerasan, Pindai Folder, Riwayat USB, dst.; deskripsi halaman diperbarui.
  - **Fix PowerShell**: `run_hidden_powershell` / `run_hidden_powershell_with_stdin` menghapus env `PSModulePath` warisan agar Windows PowerShell 5.1 tidak mencoba memuat modul PowerShell 7 (sebelumnya `Get-AuthenticodeSignature` gagal senyap saat aplikasi dijalankan dari pwsh 7 → semua signature `Unavailable` dan scan file security terdampak).
  - Command baru di `lib.rs`: `scan_folder_snapshot`, `list_folder_snapshots`, `diff_folder_snapshot`, `delete_folder_snapshot`, `get_alert_history`, `clear_alert_history`, `export_app_backup`, `restore_app_backup`, `scan_usb_history`; panel baru + entri Command Palette.
- [x] **Item 6 - Incident Report gabungan (`694567f`)**: `incident.rs` + command `generate_incident_report` + kartu UI di `ReportsPanel`. Menggabungkan Evidence Pack baru, Hardening, Baseline diff, dan Audit Trail (200 entri terakhir) ke `%LOCALAPPDATA%\SandiDesk\reports\incident\IR-YYYYMMDD-HHMMSS\{incident.html,incident.json,manifest.json,manifest.sha256}`; audit `incident.generate`; redaksi semua `true` dari UI. Smoke runtime membuktikan manifest SHA-256 cocok, 5 section HTML, CSS print, dan audit tercatat.
- [x] **Polish rilis (`694567f`)**: plugin updater dihapus dari Rust/frontend/konfigurasi, prompt & tautan Saweria dihapus, URL GitHub mengarah ke `oneew/mydevice`, What's New menyorot SandiDesk, ikon kustom (`src-tauri/icons/`, `public/logo.png`), `sandidesk.exe` dikecualikan dari proteksi diri, HelpPage tanpa statistik/updater/Saweria, build release NSIS/MSI berhasil.
- [x] **Palet warna minimal (`042ca41`)**: `src/index.css` memakai satu aksen cyan (`#22d3ee`) untuk tema gelap/terang; tema `emerald`/`amber`/`violet` dihapus dan pemilih aksen di SettingsPage disederhanakan menjadi toggle Tema (gelap/terang) + Bahasa.

## 4. Kontrak penting yang harus dipertahankan

- **Data lokal:** `%LOCALAPPDATA%\SandiDesk\` (`audit/`, `baselines/`, `evidence/`, `reports/`, `hardening/`, `alerts/`, `ioc/`, `templates/`, `folders/`, `backups/`). Jangan campur dengan `%LOCALAPPDATA%\MyDevice\`.
- **Audit Trail:** JSONL append-only bulanan `actions-YYYY-MM.jsonl`, field camelCase `{ts, action, target, paramsSummary, result, elevated, appVersion}`; tanpa command edit/hapus; nilai rahasia tidak dicatat (VT key = `<redacted>`); restore backup tidak menimpa file audit lama.
- **Baseline:** `b-YYYYMMDD-HHMMSS.json`, kategori; kategori gagal masuk `failedCategories/warnings` dan dilewati (bukan drift). Nilai startup: `command | location | scope | enabled`.
- **Evidence Pack:** folder `EP-YYYYMMDD-HHMMSS\` berisi `report.html`, `data.json`, `manifest.json`, `manifest.sha256`; redaksi sebelum tulis.
- **Hardening:** hanya item registry yang aman+reversibel punya fix otomatis; backup lama tidak ditimpa; HKLM fix butuh Admin.
- **Alert rules:** default OFF; sanitasi/validasi saat simpan; cooldown min 5 detik; aksi sound/toast lewat event frontend; riwayat di `alerts/events.jsonl` (maks 500).
- **IOC:** offline/manual import only; max size/entry dibatasi; match adalah indikator (bukan bukti kompromi otomatis). Snapshot folder bukan IOC.
- **Backup/Restore:** allowlist subdir + ekstensi; tolak path traversal; batas ukuran; backup pengaman sebelum restore.
- **Keamanan kode:** jangan interpolasi input user ke PowerShell; pakai `sysbin.rs`; path input divalidasi; fitur ubah sistem harus tercatat audit trail. Untuk PowerShell 5.1, `PSModulePath` dinormalisasi di `monitor.rs`.
- **Incident Report:** folder `IR-YYYYMMDD-HHMMSS\` berisi `incident.html`, `incident.json`, `manifest.json`, `manifest.sha256`; 5 section (Evidence Pack, Hardening, Baseline diff, Audit Trail, ringkasan); audit `incident.generate`.
- **UI:** dwibahasa ID/EN, dark/light tetap jalan, gaya native console (`rounded-md`, border slate), satu aksen cyan (`#22d3ee`); tema multi-aksen dihapus.
- **Jangan commit:** `node_modules/`, `dist/`, `src-tauri/target/`, arg debug CDP di `tauri.conf.json`, rahasia/log personal.

## 5. Verifikasi terakhir (lulus, 27-28 Des 2026)

- `npm run build` (tsc + vite) - lulus setelah perubahan palet warna.
- `cd src-tauri; cargo check --all-targets` - lulus.
- `cd src-tauri; cargo test --lib` - **112 passed, 0 failed**.
- `npm run tauri build` - lulus (exit 0, ~13 menit); artefak:
  - `src-tauri/target/release/bundle/nsis/SandiDesk_3.2.0_x64-setup.exe` (~3.65 MiB)
  - `src-tauri/target/release/bundle/msi/SandiDesk_3.2.0_x64_en-US.msi` (~5.25 MiB)
  - Installer final di-build ulang setelah commit `042ca41` agar memuat palet warna baru.
- Smoke runtime `npm run tauri dev` via CDP (arg `--remote-debugging-port=9222` ditambahkan sementara di `tauri.conf.json`, sudah di-revert):
  - **Incident Report**: API + UI menghasilkan `IR-20261227-153614` dan `IR-20261227-153859`; manifest SHA-256 cocok, 5 section HTML, print CSS ada.
  - **Hardening**: fix/revert `autorun` mengubah skor 71 → 75 → 71 dan tercatat di audit trail.
  - **Alert rules**: aturan uji terpicu, riwayat tercatat, audit `alert.trigger` muncul, lalu dikembalikan ke default (OFF) dan riwayat dibersihkan.
  - **IOC Watchlist**: impor/pindai/bersihkan berhasil (match `sandidesk.exe`), watchlist dikosongkan lagi.
  - **CSV startup**: BOM + header `id,name,location,scope,command,impact,impactReason,canDelete,enabled,signatureStatus,publisher`, 8 baris.
  - **Help/Reports UI**: tanpa Saweria/updater/statistik; kartu Incident Report & Backup tersedia.
  - **Fase 3.5**: startup signature (8 item, 5 aktif + 3 nonaktif, semua Valid + publisher; cache 8 ms), folder scan/diff (added/modified/removed), backup/restore (restored 2, skipped 1, safety backup dibuat), USB history 47 entri, panel UI baru tampil.
- Smoke meninggalkan artefak lokal di `%LOCALAPPDATA%\SandiDesk\` (laporan IR/evidence, entri audit, CSV startup).

## 6. Status & langkah berikutnya

1. **Semua fitur, polish, item 6, build installer, dan push selesai** di branch `feat/fase2-evidence-baseline-audit`.
2. Opsional: buat Pull Request ke `main` via `https://github.com/oneew/mydevice/pull/new/feat/fase2-evidence-baseline-audit`, lalu review & merge.
3. Opsional: uji instalasi bersih dari NSIS/MSI di mesin/VM terpisah.
4. Fase 4 (AI opsional) tetap dilewati sesuai keputusan offline-first; bila nanti diputuskan: layer data `--mcp` stdio read-only.

## 7. Risiko / catatan

- Beberapa identifier internal sengaja masih `mydevice` (event `mydevice://...`, localStorage `mydevice_settings_v25`, path legacy). Jangan rename buta.
- Field `theme` di pengaturan lama tetap disimpan untuk kompatibilitas JSON, tetapi tidak lagi mengubah warna (satu aksen cyan).
- `App.tsx`/`SecurityPage.tsx` besar; pecah saat menyentuh area terkait bila perlu.
- Signature startup di-cache per proses (500 path); jika file exe diganti saat aplikasi berjalan, status tanda tangan baru muncul setelah aplikasi di-restart.
- Scan folder dan signature startup berjalan di `spawn_blocking`; folder sangat besar dibatasi 5000 file/64 MB per file.
- Mesin uji tidak punya `Enum\USBSTOR`, jadi jalur storage USB baru diuji lewat unit test parsing; verifikasi di mesin dengan flashdisk nyata bila perlu.

## 8. Cara membaca cepat

1. `AI-HANDOFF.md` (file ini)
2. `docs/fork/05-roadmap.md`
3. `docs/fork/07-keputusan-desain.md`
4. `AGENTS.md`
