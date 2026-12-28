# 05 - Roadmap

Status per 28 Desember 2026 (diperbarui setelah polish rilis `694567f`, palet warna `042ca41`, ikon logo `0ddaf23`, dan 4 temuan user `591d187`/merge `e09f05a`). Centang saat selesai; tambahkan catatan tanggal.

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
- [x] `cargo test --lib` sukses - **56 passed, 0 failed** (1m 16s; 73 setelah Fase 2; 97 setelah Fase 3; 109 setelah Fase 3.5; 112 setelah polish + Incident Report; 118 setelah 4 temuan user)
- [x] **Refactor UI native console** (branch `refactor/ui-native-console`, commit `4fbb189`) - lihat `AI-HANDOFF.md`
- [x] `npm run tauri dev` - aplikasi jalan, window utama terbuka & dashboard memuat data live (26 Des 2026); screenshot: `%LOCALAPPDATA%\Temp\opencode\ui-dark.png`
- [x] Putuskan & catat di ADR: nama produk, identifier Tauri, kebijakan updater - ADR D7, commit `8455d4f`
- [x] Cek manual UI: mode terang (Settings), halaman Security/Storage/Tools/Health, tray, dwibahasa ID/EN (smoke CDP 27 Des 2026)
- [x] Ganti remote `origin` ke repo pribadi `https://github.com/oneew/mydevice.git` dan push branch

## Fase 2 - Inti Sandiman (P0) (? selesai 26 Des 2026, commit `6a095da`)

- [x] **F3 Audit Trail lokal** - modul `audit_log.rs`, JSONL per bulan di `%LOCALAPPDATA%\SandiDesk\audit\`, integrasi ke command aksi, panel riwayat + ekspor CSV/JSON
- [x] **F1 Evidence Pack** - bundel folder `EP-YYYYMMDD-HHMMSS\`: `report.html` + `data.json` + `manifest.json` + `manifest.sha256`; redaksi hostname/username/serial/IP-MAC sebelum ditulis; metadata pemeriksa (kasus, pemeriksa, instansi, catatan)
- [x] **F2 Baseline Snapshot & Diff** - 9 kategori, simpan/bandingkan dengan kondisi live atau baseline lain, ekspor HTML/JSON, badge drift, kategori gagal dilewati (bukan drift)
- [x] Test unit + `npm run build` + `cargo check --all-targets` + `cargo test --lib` - **73 passed, 0 failed**
- [x] Verifikasi runtime `tauri dev` (CDP): Evidence Pack + redaksi + hash manifest, buat baseline + diff + ekspor, Audit Trail UI + ekspor CSV/JSON
- [x] Update dokumen fork + `AI-HANDOFF.md`

## Fase 3 - Hardening & deteksi (P1) (? selesai 26 Des 2026, commit `c065241`)

- [x] **F4 Hardening Checklist** - `hardening.rs`: cek UAC/Defender/Firewall/BitLocker/Secure Boot/TPM/SMBv1/RDP-NLA/autorun/SmartScreen/Windows Update/admin lokal/Recall/clipboard cloud; status OK/Rekomendasi/Gagal/Unknown; skor; perbaikan registry aman+reversibel (backup) + audit trail; referensi kebijakan; masuk Evidence Pack.
- [x] **F5 Custom Alert Rules** - `alerts.rs`: aturan JSON di `%LOCALAPPDATA%\SandiDesk\alerts\rules.json`, preset default OFF, durasi+cooldown, aksi toast/audit/notifikasi Windows/suara; evaluasi metrik di loop 3 detik + worker stateful 15 detik; event `mydevice://custom-alert`.
- [x] **F6 IOC Watchlist Lokal** - `ioc.rs`: impor CSV/JSON tervalidasi (max 512 KB/5000 entri), cocokkan hash/filename/port/IP saat scan proses-file-koneksi, label "Watchlist match", offline tanpa feed otomatis.
- [x] **F7 Template laporan & CSV** - `reports.rs`: template kop/footer lokal, CSS `@media print` (Save as PDF via browser/WebView), ekspor CSV proses/koneksi/startup (BOM + formula-safe).
- [x] `npm run build` lulus; `cargo check --all-targets` lulus; `cargo test --lib` **97 passed, 0 failed**.
- [x] Smoke test runtime `tauri dev` untuk Fase 3: fix/revert hardening (skor 71→75→71), trigger alert + riwayat + audit `alert.trigger`, impor/pindai/bersihkan IOC, ekspor CSV startup, Incident Report + print CSS; arg debug CDP sudah dibersihkan dari `tauri.conf.json`.
- [x] Commit kode Fase 3 + update dokumen/handoff final.

## Fase 3.5 - Nilai tambah Sandiman (selesai 27 Des 2026, commit `1703747`)

- [x] **R8 Scan Folder (Snapshot + Diff)** - `folder_scan.rs` + `FolderPanel.tsx`: snapshot SHA-256 manual per folder (rekursif, maks 5000 file / 64 MB per file, symlink dilewati) di `%LOCALAPPDATA%\SandiDesk\folders\snapshots.json` (maks 50 folder); "Bandingkan Sekarang" memindai ulang live → file baru/diubah/dihapus; tidak dicampur ke Watchlist IOC.
- [x] **R9 Riwayat Alert** - `alerts.rs` + `AlertsPanel.tsx`: setiap alert terpicu dicatat ke `alerts\events.jsonl` (maks 500, dipangkas otomatis); command `get_alert_history` / `clear_alert_history`; kartu riwayat dengan refresh/hapus.
- [x] **R10 Backup & Restore data SandiDesk** - `backup.rs` + `ReportsPanel.tsx`: bundel JSON di `%LOCALAPPDATA%\SandiDesk\backups\` (audit, baseline, template, alert + riwayat, IOC, hardening, folder); validasi path/ukuran; backup pengaman `pre-restore-*.json`; file audit lama tidak ditimpa; API key & evidence/reports tidak ikut.
- [x] **R11 Status + tanda tangan Startup** - `StartupItem` + `enabled`/`signatureStatus`/`publisher`; item nonaktif tidak lagi disembunyikan; verifikasi Authenticode batch PowerShell stdin + cache; kolom baru di SecurityPage & CSV startup; hash alert + baseline menyertakan `enabled`.
- [x] **R12 Riwayat Perangkat USB (manual, read-only)** - `usb.rs` + `UsbPanel.tsx`: baca registry `Enum\USBSTOR` + `Enum\USB` saat tombol ditekan, nama dibersihkan, simpan JSON ke `reports\SandiDesk-USB-History-*.json` + audit trail `usb.history.scan`; tanpa timestamp (registry tidak menyimpan waktu andal).
- [x] **Lokalisasi label tab workbench** ke Bahasa Indonesia (Paket Bukti, Baseline & Perubahan, Jejak Audit, Pengerasan, Pindai Folder, Riwayat USB, dst.).
- [x] **Fix PowerShell 5.1** - `run_hidden_powershell*` menghapus `PSModulePath` warisan dari PowerShell 7 agar `Get-AuthenticodeSignature` (dan modul Security) tidak gagal dimuat.
- [x] Verifikasi: `npm run build`, `cargo check --all-targets`, `cargo test --lib` **109 passed, 0 failed**; smoke `tauri dev` via CDP untuk startup signature, folder scan/diff, backup/restore, USB history, dan panel UI baru.
- [x] Push ke GitHub (`origin` = `https://github.com/oneew/mydevice.git`, branch `feat/fase2-evidence-baseline-audit`).
- [x] **Item 6 selesai (`694567f`)**: Incident Report gabungan (Evidence Pack + Hardening + Baseline Diff + Audit Trail) di `reports\incident\IR-*` dengan HTML/JSON/manifest/SHA-256 + audit `incident.generate`; smoke runtime lulus.

## Fase 3.6 - 4 temuan user (selesai 28 Des 2026, commit `591d187`, merge `e09f05a`)

- [x] **Toggle mode gelap/terang di top bar** - tombol Gelap/Terang (ikon Moon/Sun) tepat di kiri tombol bahasa di `Titlebar.tsx`, terhubung ke `settings.lightMode` (`html.light-theme`).
- [x] **SSD portable di Hardware Health** - `get_disk_health` menggabungkan `Get-PhysicalDisk` + `Win32_DiskDrive` + `Get-Partition`: model, serial, firmware, interface, operational status, drive letters, `isUsb`; placeholder `Wear=0` USB diabaikan; badge "S.M.A.R.T. terbatas" + kartu Identitas Drive saat bridge tidak mengekspos sensor. Native SMART USB (SAT/SCSI pass-through) tidak didukung bridge SanDisk `VID_0781&PID_55BB`.
- [x] **Mode Screenshot berfungsi di semua tab** - tombol dipindah ke tab strip Hardware Health; masking diperluas (computerName, manufacturer/model, motherboard/BIOS, serial, IPv4, MAC, GPU, RAM part number, nama volume, battery, nama disk) + Salin Spec; `export_health_report(privacy_mask)` menyensor HTML report (host/user/model/disk/volume/GPU).
- [x] **Menu Scan / Antivirus** - modul `defender_scan.rs` + halaman `ScanPage.tsx` + item sidebar "Pemindaian / Antivirus" (ID) / "Antivirus Scan" (EN): Quick, Full, Pindai Folder, Pindai Berkas via `MpCmdRun.exe`; status Defender, progress + output live, hasil, riwayat 30 scan (`scan/history.json`); validasi path ketat; audit `defender.scan.start`/`defender.scan.finish`; opsi startup page, Command Palette, dan `defender_full_scan` di Tools.
- [x] Verifikasi: `npm run build` lulus, `cargo check --all-targets` lulus, `cargo test --lib` **118 passed, 0 failed**; build rilis NSIS/MSI sukses (`sandidesk.exe` SHA-256 `1BFEDD46...C9FD33`, NSIS `249BFF7A...56A19`, MSI `BF0FD0F5...52BA1`); smoke CDP lulus (disk USB, Mode Screenshot, export HTML bermask, status Defender, Custom + Quick Scan via UI, navigasi menu Scan, toggle tema); integrasi 8 rekomendasi dari analisis C.U.R.E (status code compile lulus, fitur ADS siap implementasi).

## Fase 3.7 - Penyederhanaan UI (style netral, 28 Des 2026)

- [x] Semua warna non-cyan (amber, rose, emerald, violet, indigo, sky, teal, orange, blue) dipetakan ke ramp abu netral via variabel CSS di `src/index.css` (`:root` + `html.light-theme`); cyan tetap satu aksen; framework tetap Tailwind.
- [x] Kartu metrik di `HardwareHealthPage.tsx` diseragamkan (radius, border, padding, min-height seragam, teks netral slate) untuk seluruh aplikasi.
- [x] Verifikasi: `npm run build` lulus; `npm run tauri build` rilis berikutnya lolos.
- [x] **Scan drive root** - `validate_scan_target` di `src-tauri/src/defender_scan.rs` menerima path drive root (mis. `C:\`); UI Scan menambah kartu 'Scan Drive (root)' dengan dropdown drive (C/D/E/F) + tombol Scan; unit test baru `validates_drive_root_paths`.

## Fase 4 - Integrasi AI (P1/P2)

- [ ] Refactor layer data agar bisa dipakai di luar Tauri runtime
- [ ] **MCP server stdio (`--mcp`)** - tools read-only (snapshot, proses, koneksi, audit, baseline, audit trail)
- [ ] Panduan koneksi di Settings + contoh config opencode / Claude Desktop
- [ ] (Opsional) **Panel Assistant BYOK / Ollama** - preview + redaksi + simpan key di Credential Manager + audit event
- [ ] (Opsional) Local HTTP API `127.0.0.1` dengan token

## Fase 5 - Polish & rilis (P2)

- [x] Rebranding nama & identifier (SandiDesk, `io.github.oneew.sandidesk`) - commit `8455d4f`; ikon masih upstream
- [x] Kebijakan updater fork: nonaktifkan updater upstream (pembaruan manual) - ADR D7, commit `8455d4f`
- [x] Bersihkan `tauri-plugin-updater` (Rust/frontend/konfigurasi) + ikon kustom + audit link/statistik/Saweria upstream + proteksi `sandidesk.exe` (`694567f`)
- [x] Palet warna minimal satu aksen cyan + pemilih aksen dihapus dari Settings (`042ca41`)
- [x] Utilitas tambahan F8 (hash calculator, encode/decode, inventaris host) - **dilewati** (di luar cakupan rilis pribadi)
- [ ] Review keamanan diff fork, `cargo audit`, `npm audit` (opsional sebelum rilis publik)
- [x] Paket rilis pribadi NSIS/MSI: `SandiDesk_3.2.0_x64-setup.exe`, `SandiDesk_3.2.0_x64_en-US.msi` (build ulang final setelah `042ca41`)
- [x] Incident Report gabungan: Evidence Pack + Audit Trail + Hardening + Baseline Diff (`694567f`)

## Ide masa depan (backlog)

- Dukungan multi-PC via ekspor/impor Evidence Pack (tanpa jaringan)
- Template checklist sesuai kebijakan instansi (user-defined)
- Migrasi sisa PowerShell ke native Win32
- Mode "laporan dinas" dengan format kop surat
- Dukungan bahasa tambahan bila perlu
