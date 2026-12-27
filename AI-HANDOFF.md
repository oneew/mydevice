# AI-HANDOFF - SandiDesk (fork MyDevice)

> Dokumen singkat untuk melanjutkan pekerjaan di sesi/agent berikutnya.
> Tanggal: 27 Desember 2026.

## 1. Ringkasan proyek

- **SandiDesk** adalah fork pribadi dari `mosyahi/mydevice` (desktop utility Windows, Rust + Tauri v2, MIT, upstream v3.2.0 / `680ce2fd`).
- Target platform: **Windows saja**.
- Persona utama: **Sandiman / tim IT-keamanan** (Opsi A) - fitur teknis lanjutan dipertahankan.
- Fokus: audit trail, evidence pack, baseline/drift, hardening, alert rules + riwayat, IOC lokal, template laporan/CSV, snapshot folder, backup/restore data lokal, riwayat USB manual, status + tanda tangan startup. AI/MCP/Google Drive dilewati (offline-first / zero telemetry).
- Bahasa komunikasi & dokumen: **Indonesia**. UI app: **dwibahasa ID/EN**.

## 2. Lokasi & status repo

- Path: `C:\Users\Administrator\mydevice-sandiman`
- Branch aktif: `feat/fase2-evidence-baseline-audit` (dipakai untuk Fase 2, Fase 3, dan Fase 3.5)
- Commit terbaru kode: `1703747` (`feat(workbench): add folder scan, alert history, backup/restore, startup signatures, and USB history`)
- Commit sebelumnya: `4ca6685` (dokumen Fase 3), `c065241` (Fase 3), `6a095da` (Fase 2), `1f1f5f8` (dokumen Fase 2)
- `main` = mirror upstream. **Jangan commit/push langsung ke `main`** (lihat `AGENTS.md`).
- Remote `origin` = `https://github.com/oneew/mydevice.git`. **Repo GitHub `oneew/mydevice` belum ada**, sehingga `git push` masih gagal (`Repository not found`). Buat repo dulu (private) atau ganti URL remote.
- Working tree bersih setelah commit kode `1703747`; dokumen ini + roadmap di-commit terpisah (`docs(handoff): ...`).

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
- [ ] **Ditunda**: item 6 - Incident Report gabungan (Evidence Pack + Audit Trail + Hardening + Baseline Diff) menunggu versi stabil.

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
- **UI:** dwibahasa ID/EN, dark/light tetap jalan, gaya native console (`rounded-md`, border slate).
- **Jangan commit:** `node_modules/`, `dist/`, `src-tauri/target/`, arg debug CDP di `tauri.conf.json`, rahasia/log personal.

## 5. Verifikasi terakhir (lulus, 27 Des 2026)

- `npm run build` (tsc + vite) - lulus.
- `cd src-tauri; cargo check --all-targets` - lulus.
- `cd src-tauri; cargo test --lib` - **109 passed, 0 failed**.
- Smoke runtime `npm run tauri dev` via CDP (arg `--remote-debugging-port=9222` ditambahkan sementara di `tauri.conf.json`, sudah di-revert):
  - `get_startup_items`: 8 item, 5 aktif + 3 nonaktif, semua `signatureStatus=Valid` dengan publisher (Google LLC, Microsoft Windows, Oracle America, dst.); panggilan pertama ~2,8 dtk (batch PowerShell), berikutnya 8 ms (cache).
  - Folder scan 2 file → diff tanpa perubahan (unchanged 2); setelah ubah/tambah/hapus → added `new.txt`, modified `a.txt` (hash sebelum/sesudah beda), removed `sub/b.txt`; delete snapshot OK.
  - Backup: 3 file (lalu 4 setelah template dsb.) → restore restored 2, skipped 1 (audit lama tidak ditimpa), safety backup `pre-restore-*.json` dibuat; tombol UI "Buat Backup" menampilkan "Backup terakhir".
  - USB: 47 entri dari `Enum\USB` (mesin ini tidak punya key `USBSTOR`), nama `@oem76.inf,...` sudah bersih, JSON report ditulis.
  - UI tab workbench (ID) tampil: Pindai Folder, Riwayat USB (klik "Pindai Riwayat USB" → 47 baris tabel + path ekspor), Aturan Alert (kartu "Riwayat Alert Terpicu"), Laporan & CSV (kartu "Backup & Restore Data SandiDesk").
  - Security → Startup & Tasks: header "Nama Aplikasi / Penerbit" + "Status & Tanda Tangan"; baris menampilkan publisher, badge Aktif/Nonaktif + Bertanda Tangan.
- Smoke runtime Fase 3 (fix/revert hardening, trigger alert nyata, impor/pindai IOC, ekspor CSV, print PDF) **belum** diuji ulang menyeluruh.

## 6. Belum diverifikasi / langkah berikutnya

1. **Commit dokumen** (`AI-HANDOFF.md`, roadmap) di branch yang sama.
2. **Push**: buat repo GitHub `oneew/mydevice` (atau ganti remote), lalu `git push -u origin feat/fase2-evidence-baseline-audit`. `origin` saat ini sudah `https://github.com/oneew/mydevice.git` tapi repo belum ada.
3. **Build installer**: `npm run tauri build` (NSIS/MSI) belum pernah jalan; artefak nanti di `src-tauri/target/release/bundle/`. Sebelum rilis: bersihkan `tauri-plugin-updater` Rust, ganti ikon, audit link GitHub/Saweria upstream, tambah `sandidesk.exe` ke daftar proteksi.
4. **Smoke Fase 3 menyeluruh** (bila diperlukan): hardening fix/revert, trigger alert nyata + cek riwayat, impor IOC, ekspor CSV startup (kolom baru), print PDF laporan.
5. **Fase 4 (AI opsional)** bila diputuskan: layer data untuk `--mcp` stdio read-only, panduan Settings; saat ini AI/MCP/Google Drive dilewati (offline-first).
6. **Item 6 (ditunda)**: Incident Report gabungan (Evidence Pack + Audit Trail + Hardening + Baseline Diff) setelah versi stabil.

## 7. Risiko / catatan

- Repo GitHub `oneew/mydevice` belum ada → push terblokir sampai dibuat.
- Build installer NSIS/MSI belum diuji; `createUpdaterArtifacts` masih true di `tauri.conf.json` walau plugin updater upstream dinonaktifkan.
- `tauri-plugin-updater` masih terdaftar di builder Rust.
- Beberapa identifier internal sengaja masih `mydevice` (event `mydevice://...`, localStorage `mydevice_settings_v25`, path legacy). Jangan rename buta.
- `App.tsx`/`SecurityPage.tsx` besar; pecah saat menyentuh area terkait bila perlu.
- Signature startup di-cache per proses (500 path); jika file exe diganti saat aplikasi berjalan, status tanda tangan baru muncul setelah aplikasi di-restart.
- Scan folder dan signature startup berjalan di `spawn_blocking`; folder sangat besar dibatasi 5000 file/64 MB per file.
- Mesin uji tidak punya `Enum\USBSTOR`, jadi jalur storage USB baru diuji lewat unit test parsing; verifikasi di mesin dengan flashdisk nyata bila perlu.

## 8. Cara membaca cepat

1. `AI-HANDOFF.md` (file ini)
2. `docs/fork/05-roadmap.md`
3. `docs/fork/07-keputusan-desain.md`
4. `AGENTS.md`
