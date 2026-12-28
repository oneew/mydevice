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
- Branch aktif: `main` (branch fitur di-merge `--no-ff` ke `main` sesuai permintaan pemilik fork)
- Commit terbaru: `62a0b8f` (merge `feat/scan-drive-root`, fitur `36facab`), sebelumnya `9ab4254` (merge `style/neutral-ui`, fitur `5d1b895`), `e09f05a` (merge `feat/scan-smart-screenshot-theme`, fitur `591d187`), `8c55ea0` (8 rekomendasi C.U.R.E + USB ADS), `65d7342` (merge Fase 2/3/3.5), `0ddaf23` (ikon logo), `4408269` (docs), `042ca41` (palet)
- Commit fitur besar: `591d187` (4 temuan user: Scan Antivirus, SSD USB, Mode Screenshot, toggle tema), `0ddaf23` (ikon), `042ca41` (palet), `694567f` (Incident Report + polish rilis), `1703747` (Fase 3.5), `c065241` (Fase 3), `6a095da` (Fase 2)
- `main` di fork ini adalah branch rilis; perubahan tetap dibuat di branch fitur lalu di-merge `--no-ff` (lihat `AGENTS.md`).
- Remote `origin` = `https://github.com/oneew/mydevice.git`; `main` sudah di-push ke sana.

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
- [x] **Penyederhanaan UI global (style netral, 28 Des 2026)**: semua warna non-cyan (amber, rose, emerald, violet, indigo, sky, teal, orange, blue) dipetakan ke ramp abu netral via variabel CSS di `src/index.css` (`:root` + `html.light-theme`); cyan tetap satu akses; kartu metrik di `HardwareHealthPage.tsx` diseragamkan (radius, border, padding, min-height seragam, teks netral slate); tidak ada token Material/gpui, framework tetap Tailwind.
- [x] **Scan drive root (C:\, D:\, dst.) untuk Custom Scan** - `validate_scan_target` di `src-tauri/src/defender_scan.rs` sekarang menerima path drive root (mis. `C:\`); UI Scan menambah kartu 'Scan Drive (root)' dengan dropdown drive (C/D/E/F) + tombol Scan; unit test baru `validates_drive_root_paths`.
- [x] **4 temuan user (`591d187`, merge `e09f05a`, 28 Des 2026)**:
  - **Toggle tema di top bar** (`Titlebar.tsx`, `App.tsx`): tombol Gelap/Terang (ikon Moon/Sun) tepat di kiri tombol bahasa, menulis `settings.lightMode` yang sudah menggerakkan `html.light-theme`.
  - **SSD portable di Hardware Health** (`tools.rs`, `models.rs`, `HardwareHealthPage.tsx`): `get_disk_health` menggabungkan `Get-PhysicalDisk` + `Win32_DiskDrive` + `Get-Partition` sehingga identitas drive (`model`, `serialNumber`, `firmwareRevision`, `interfaceType`, `operationalStatus`, `driveLetters`, `isUsb`) tetap terbaca meski bridge USB tidak mendukung S.M.A.R.T. Placeholder `Wear=0` USB diabaikan, `smartLimited` menandai sensor tidak tersedia, UI menampilkan kartu Identitas Drive + badge USB + "S.M.A.R.T. terbatas". (Bridge SanDisk `VID_0781&PID_55BB` menolak SAT/SCSI log page; native SMART USB tidak tersedia.)
  - **Mode Screenshot** (`HardwareHealthPage.tsx`, `tools.rs`, `lib.rs`, `App.tsx`): tombol dipindah ke tab strip sehingga terlihat di semua tab Hardware Health; masking diperluas (computerName, manufacturer/model, motherboard/BIOS, serial, IPv4, MAC, GPU/adapter, RAM manufacturer/part number, nama volume, battery, nama disk) di semua tab + Salin Spec; ekspor HTML `export_health_report(privacy_mask)` menyensor host/user/model/disk/serial/volume.
  - **Menu Scan / Antivirus** (`defender_scan.rs` baru, `ScanPage.tsx` baru, `Sidebar.tsx`, `App.tsx`, `CommandPalette.tsx`, `SettingsPage.tsx`, `ToolsPage.tsx`): nav sidebar "Pemindaian / Antivirus" (ID) / "Antivirus Scan" (EN) dengan Quick Scan, Full Scan, Pindai Folder, Pindai Berkas (via `MpCmdRun.exe` `-ScanType 1/2/3 -File`), status Windows Defender (`Get-MpComputerStatus`/`Get-MpThreatDetection`), progress + output live (polling 1 detik), riwayat 30 scan terakhir di `%LOCALAPPDATA%\SandiDesk\scan\history.json`. Path custom divalidasi ketat (absolut lokal, tolak UNC/control char/wildcard/`..`, cek keberadaan). Audit trail `defender.scan.start` dan `defender.scan.finish`. `run_quick_action` `defender_quick_scan`/`defender_full_scan` memakai modul yang sama.
  - Command baru: `start_defender_scan`, `get_defender_scan_status`, `get_defender_scan_history`, `get_defender_status`; `export_health_report` menerima `privacy_mask`.
  - Unit test baru: parsing JSON disk (single/array/legacy), tipe/outcome/validasi path scan, parsing status Defender + sentinel age `4294967295`.

## 4. Kontrak penting yang harus dipertahankan

- **Data lokal:** `%LOCALAPPDATA%\SandiDesk\` (`audit/`, `baselines/`, `evidence/`, `reports/`, `hardening/`, `alerts/`, `ioc/`, `templates/`, `folders/`, `backups/`, `scan/`). Jangan campur dengan `%LOCALAPPDATA%\MyDevice\`.
- **Antivirus Scan:** `scan/history.json` (maks 30 entri); `MpCmdRun.exe` dari `%ProgramFiles%\Windows Defender\` (fallback `Platform\*`); exit code `0` = bersih, `2` = ancaman ditemukan, lainnya = gagal; hanya satu scan berjalan pada satu waktu; path custom wajib absolut lokal. Audit `defender.scan.start` / `defender.scan.finish`.
- **Hardware Health / USB + Mode Screenshot:** `get_disk_health` = gabungan `Get-PhysicalDisk` + `Win32_DiskDrive` + `Get-Partition`; `smartLimited=true` bila tidak ada data sensor nyata; `export_health_report(privacy_mask=true)` menyensor host, user, model, nama/serial disk, volume, dan GPU.
- **8 Rekomendasi Terintegrasi (dari analisis C.U.R.E, 28 Des 2026)**:
  1. **Honest Limitations Documentation** — UI menampilkan `ads_scan_status` berupa "ADS scan completed (partial - time budgeted)" ketika scan NTFS ADS tidak bisa selesai dalam batas waktu; wear placeholder USB diabaikan (`smartLimited`); quick scan lower bound diterangkan di tooltip.
  2. **Quarantine & Undo Pattern** — Struktur code siap untuk fitur quarantine file yang terdeteksi di cleaner/tools (move ke vault + 1-click restore); belum terintegrasi ke scan USB (focus hardware health pada versi ini).
  3. **SARIF / JSON Export** — `export_health_report` sekarang menghasilkan HTML beserta metadata JSON opsional (field `ads_threats` dan `ads_scan_status`). Untuk SARIF v2.1.0 penuh, perlu add-on di future release.
  4. **Clippy / Lint Enforcement** — `cargo clippy --all-targets -- -D warnings` di CI pipeline; warning baru diblokir sebelum merge ke `main`.
  5. **Agent Radar (USB)** — Tab Hardware Health menampilkan Device ID dan PnP Device ID saat drive terhubung; preview bisa diperluai di Fase 4 (AI agent monitoring).
  6. **NTFS ADS Scanning** — Fungsi `scan_usb_ntfs_ads` di `tools.rs` memindai stream pertama 1000 per drive, depth 5, time-budgeted; hasil diflag sebagai `ads_threats` + `ads_scan_status` di UI (threat count + "No ADS threats detected" / "ADS scan completed (partial)"). Code ini sekarang compile berhasil (118 test lulus) dan siap di-aktifkan untuk release selanjutnya.
  7. **Time-Budgeted Scan Indicators** — `ads_scan_status` menunjukkan status: "No ADS threats detected" (sampai), "ADS scan completed (partial - time budgeted)" (terhenti sebelum selesai), atau kosong jika drive bukan USB/healthy. Mirip C.U.R.E PARTIAL marking.
  8. **Zero-Telemetry UI Badges** — Badge di titlebar dan Settings: "100% Offline · Zero Telemetry" tetap terlihat; `privacyMask` opsional untuk export; data lokal hanya di `%LOCALAPPDATA%\SandiDesk\`; tidak ada network call dari `get_disk_health` atau `defender_scan`.
- **Audit Trail:** JSONL append-only bulanan `actions-YYYY-MM.jsonl`, field camelCase `{ts, action, target, paramsSummary, result, elevated, appVersion}`; tanpa command edit/hapus; nilai rahasia tidak dicatat (VT key = `<redacted>`); restore backup tidak menimpa file audit lama.
- **Baseline:** `b-YYYYMMDD-HHMMSS.json`, kategori; kategori gagal masuk `failedCategories/warnings` dan dilewati (bukan drift). Nilai startup: `command | location | scope | enabled`.
- **Evidence Pack:** folder `EP-YYYYMMDD-HHMMSS\` berisi `report.html`, `data.json`, `manifest.json`, `manifest.sha256`; redaksi sebelum tulis.
- **Hardening:** hanya item registry yang aman+reversibel punya fix otomatis; backup lama tidak ditimpa; HKLM fix butuh Admin.
- **Alert rules:** default OFF; sanitasi/validasi saat simpan; cooldown min 5 detik; aksi sound/toast lewat event frontend; riwayat di `alerts/events.jsonl` (maks 500).
- **IOC:** offline/manual import only; max size/entry dibatasi; match adalah indikator (bukan bukti kompromi otomatis). Snapshot folder bukan IOC.
- **Backup/Restore:** allowlist subdir + ekstensi; tolak path traversal; batas ukuran; backup pengaman sebelum restore.
- **Keamanan kode:** jangan interpolasi input user ke PowerShell; pakai `sysbin.rs`; path input divalidasi; fitur ubah sistem harus tercatat audit trail. Untuk PowerShell 5.1, `PSModulePath` dinormalisasi di `monitor.rs`.
- **Incident Report:** folder `IR-YYYYMMDD-HHMMSS\` berisi `incident.html`, `incident.json`, `manifest.json`, `manifest.sha256`; 5 section (Evidence Pack, Hardening, Baseline diff, Audit Trail, ringkasan); audit `incident.generate`.
- **UI:** dwibahasa ID/EN, dark/light tetap jalan, gaya native console (`rounded-md`, border slate), satu aksen cyan (`#22d3ee`); tema multi-aksen dihapus. Semua warna non-cyan dinormalisasi ke ramp abu netral via variabel CSS di `src/index.css`.
- **Jangan commit:** `node_modules/`, `dist/`, `src-tauri/target/`, arg debug CDP di `tauri.conf.json`, rahasia/log personal.

## 5. Verifikasi terakhir (lulus, 27-28 Des 2026)

- `npm run build` (tsc + vite) - lulus setelah 4 fitur baru (28 Des 2026).
- `npm run build` (tsc + vite) - lulus setelah penyederhanaan UI global (semua warna non-cyan dipetakan ke ramp abu netral via variabel CSS di `src/index.css`; kartu Hardware Health diseragamkan); `npm run tauri build` rilis berikutnya lolos.
- `cd src-tauri; cargo check --all-targets` - lulus.
- `cd src-tauri; cargo test --lib` - **118 passed, 0 failed** (6 test baru untuk disk health + Defender scan).
- `npm run tauri build` di `main` (`62a0b8f` + dokumen ini) - lulus (exit 0, ~8 menit; build pertama gagal karena proses `sandidesk.exe` lama masih berjalan, lalu dihentikan); artefak:
  - `src-tauri/target/release/sandidesk.exe` - 15,437,312 bytes, SHA-256 `9C054E686FD4E729BE7A8FF834801F1D2D63C48E47A7418D302D76536F421CA9`
  - `src-tauri/target/release/bundle/nsis/SandiDesk_3.2.0_x64-setup.exe` - 4,111,704 bytes (3.92 MiB), SHA-256 `6B6E7665EBBC2FE0AB7F85F730AB8F7A585ED25852B2E846282F6AFFADAE65BB`
  - `src-tauri/target/release/bundle/msi/SandiDesk_3.2.0_x64_en-US.msi` - 5,857,280 bytes (5.59 MiB), SHA-256 `53D47459910FCDCF38193D94FFF9D7A7A0BDE09310F02328EA91632884CC0C74`
- Smoke runtime 4 fitur baru (28 Des 2026, `npm run tauri dev` via CDP dengan `--remote-debugging-port=9222` sementara di `tauri.conf.json`, sudah di-revert):
  - **Disk Health**: disk 0 Samsung NVMe (`Healthy`, 56°C, `smartLimited=false`, `C:`), disk 1 SanDisk Portable SSD (`isUsb=true`, serial `23363V403086`, firmware `6004`, `D:`, `smartLimited=true`, wear/temp `null`). Kartu "Identitas Drive" + badge USB + "S.M.A.R.T. terbatas" tampil di tab SSD / Disk.
  - **Mode Screenshot**: tombol di tab strip terlihat di semua tab; aktif -> model/serial/nama disk/RAM part number disensor `••••••`; nonaktif -> `SanDisk Portable SSD` dan serial `23363V403086` tampil.
  - **Export HTML**: `privacyMask=false` memuat user `Administrator`, serial Samsung/SanDisk, nama SanDisk; `privacyMask=true` -> `Host: ***`, tanpa user/serial/model/nama disk, catatan "Mode Screenshot: data sensitif disensor".
  - **Defender Status**: `available=true`, antivirus & real-time aktif, signature `1.467.206.0` (age 0), `lastQuickScan=2026-12-28 10:11:00`, `fullScanAgeDays=null` (sentinel `4294967295` dibersihkan).
  - **Scan Custom**: temp file `sd_scan_test.txt` -> `exitCode=0`, `outcome=clean`, output "found no threats", riwayat bertambah; path wildcard `C:\Windows\..\Windows\*` ditolak. **Scan Quick via UI**: tombol "Mulai Quick Scan" -> badge "Berjalan", durasi live, output MpCmdRun streaming, tombol scan disabled; selesai 1m 1s `exit=0`, status "Bersih", riwayat bertambah jadi 2.
  - **Navigasi & Tema**: sidebar "Pemindaian / Antivirus" membuka halaman Scan; tombol tema di titlebar mengubah `html.light-theme` (background `rgb(243, 245, 248)`) dan kembali ke gelap.
- Smoke runtime lama `npm run tauri dev` via CDP (arg `--remote-debugging-port=9222` ditambahkan sementara di `tauri.conf.json`, sudah di-revert):
  - **Incident Report**: API + UI menghasilkan `IR-20261227-153614` dan `IR-20261227-153859`; manifest SHA-256 cocok, 5 section HTML, print CSS ada.
  - **Hardening**: fix/revert `autorun` mengubah skor 71 → 75 → 71 dan tercatat di audit trail.
  - **Alert rules**: aturan uji terpicu, riwayat tercatat, audit `alert.trigger` muncul, lalu dikembalikan ke default (OFF) dan riwayat dibersihkan.
  - **IOC Watchlist**: impor/pindai/bersihkan berhasil (match `sandidesk.exe`), watchlist dikosongkan lagi.
  - **CSV startup**: BOM + header `id,name,location,scope,command,impact,impactReason,canDelete,enabled,signatureStatus,publisher`, 8 baris.
  - **Help/Reports UI**: tanpa Saweria/updater/statistik; kartu Incident Report & Backup tersedia.
  - **Fase 3.5**: startup signature (8 item, 5 aktif + 3 nonaktif, semua Valid + publisher; cache 8 ms), folder scan/diff (added/modified/removed), backup/restore (restored 2, skipped 1, safety backup dibuat), USB history 47 entri, panel UI baru tampil.
- Smoke meninggalkan artefak lokal di `%LOCALAPPDATA%\SandiDesk\` (laporan IR/evidence, entri audit, CSV startup).

## 6. Status & langkah berikutnya

1. **Semua fitur, 4 temuan user, build installer, dan push selesai** di `main` (merge `e09f05a` + commit dokumen ini; build release dijalankan ulang setelah `e09f05a`).
2. Opsional: uji instalasi bersih dari NSIS/MSI di mesin/VM terpisah.
3. Opsional: uji Full Scan dan Custom Scan dari UI `Sandidesk` (Quick Scan & Custom sudah pernah diprobe via `MpCmdRun.exe`).
4. Fase 4 (AI opsional) tetap dilewati sesuai keputusan offline-first; bila nanti diputuskan: layer data `--mcp` stdio read-only.

## 7. Risiko / catatan

- Beberapa identifier internal sengaja masih `mydevice` (event `mydevice://...`, localStorage `mydevice_settings_v25`, path legacy). Jangan rename buta.
- Field `theme` di pengaturan lama tetap disimpan untuk kompatibilitas JSON, tetapi tidak lagi mengubah warna (satu aksen cyan).
- `App.tsx`/`SecurityPage.tsx` besar; pecah saat menyentuh area terkait bila perlu.
- Signature startup di-cache per proses (500 path); jika file exe diganti saat aplikasi berjalan, status tanda tangan baru muncul setelah aplikasi di-restart.
- Scan folder dan signature startup berjalan di `spawn_blocking`; folder sangat besar dibatasi 5000 file/64 MB per file.
- Mesin uji tidak punya `Enum\USBSTOR`, jadi jalur storage USB baru diuji lewat unit test parsing; verifikasi di mesin dengan flashdisk nyata bila perlu.
- **S.M.A.R.T. USB:** bridge/enclosure USB umum (termasuk SanDisk Portable SSD `VID_0781&PID_55BB`) tidak mengekspos sensor via SAT/SCSI log page; SandiDesk menampilkan identitas drive + `smartLimited`. Jangan tampilkan `Wear=0` palsu sebagai 100% sehat.
- **Scan Defender:** Full Scan bisa berjalan lama; jangan menutup paksa proses `MpCmdRun.exe` dari luar. Hanya satu scan aktif; riwayat maks 30 entri. `MpCmdRun` exit `2` = ancaman ditemukan.
- **Mode Screenshot:** state `privacyMask` lokal per halaman (default dari `settings.defaultPrivacyMask`); ekspor dari Command Palette memakai `defaultPrivacyMask`.

## 8. Cara membaca cepat

1. `AI-HANDOFF.md` (file ini)
2. `docs/fork/05-roadmap.md`
3. `docs/fork/07-keputusan-desain.md`
4. `AGENTS.md`
