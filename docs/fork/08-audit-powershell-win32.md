# Audit CI & Rencana Migrasi PowerShell → Win32 Native

Dokumen ini mencatat dua hasil audit: (1) cakupan audit dependensi di CI yang sudah aktif, dan (2) inventaris panggilan PowerShell (`run_hidden_powershell*`) beserta prioritas migrasi bertahap ke API Win32 / COM / Registry native.

## 1. Status Audit Dependensi di CI

File `.github/workflows/ci.yml` **sudah** menjalankan kedua pemeriksaan audit dependensi pada setiap `push` dan `pull_request` ke `main` (`verify-windows`):

| Langkah CI | Baris | Perintah | Cakupan |
| --- | --- | --- | --- |
| Audit frontend dependencies | 30–31 | `npm audit --audit-level=high` | Dependensi Node/Vite di `package.json` |
| Audit Rust dependencies | 57–59 | `cargo audit --target-os windows --target-arch x86_64` | Crate Rust Windows x86_64 di `src-tauri/Cargo.lock` |

Catatan: tidak ada perubahan duplikat yang ditambahkan ke `ci.yml`. Peningkatan berikutnya yang opsional adalah menambahkan `cargo deny` (lisensi/duplikasi crate) atau jadwal `schedule:` mingguan agar advisory baru terdeteksi meski tidak ada push.

## 2. Inventaris Pemanggilan PowerShell (`src-tauri/src/`)

Total terdapat **23 titik eksekusi** `run_hidden_powershell` / `run_hidden_powershell_with_stdin` di 5 modul runtime:

### `security.rs` (10 panggilan)
| Baris | Fungsi | Fungsi Saat Ini |
| --- | --- | --- |
| 131 | `run_security_audit()` | Batch pemeriksaan audit keamanan |
| 896 | `query_startup_signatures()` | Verifikasi Authenticode batch item startup (stdin) |
| 1572 | `scan_suspicious_processes()` | Verifikasi Authenticode batch proses (stdin) |
| 1681 | `list_scheduled_tasks()` | Enumerasi Scheduled Tasks |
| 1985 | `get_network_diagnostics()` | Query gateway & DNS aktif |
| 2041 | `list_system_events()` | Baca Windows Event Log |
| 2145 | `inspect_file_security()` | Verifikasi Authenticode file tunggal (stdin) |
| 2310 | `list_firewall_blocks()` | Enumerasi rule Windows Firewall |
| 2407 | `block_app_firewall()` | Tambah rule Inbound/Outbound block (stdin) |
| 2442 | `unblock_app_firewall()` | Hapus rule block berdasarkan DisplayName (stdin) |

### `tools.rs` (10 panggilan)
| Baris | Fungsi | Fungsi Saat Ini |
| --- | --- | --- |
| 146 | `get_hardware_spec()` | Spesifikasi CPU/board/BIOS/audio/MAC |
| 298 | `get_disk_health()` | Kesehatan disk / S.M.A.R.T. |
| 667 | `get_device_driver_health()` | Enumerasi perangkat & error driver PnP |
| 822 | `fetch_static_ram_info()` | Info slot DIMM & counter error WHEA |
| 1173 | `detect_lenovo_gamezone()` | Deteksi namespace WMI Lenovo GameZone |
| 1225 | `get_oem_thermal_mode()` | Baca mode termal OEM |
| 1265 | `set_oem_thermal_mode()` | Ubah mode termal OEM |
| 1914 | `get_battery_health()` | Laporan daya & kesehatan baterai |
| 2041 | `get_thermal_gpu_health()` | Info termal & driver GPU |
| 2205 | `get_stability_report()` | Riwayat BSOD / hang / Kernel-Power 41 |

### Modul Lain (3 panggilan)
| File | Baris | Fungsi | Fungsi Saat Ini |
| --- | --- | --- | --- |
| `hardening.rs` | 519 | `query_batch_status()` | Cek BitLocker, Secure Boot, TPM, HotFix terakhir, dan jumlah admin lokal |
| `network_shield.rs` | 494 | `fetch_active_dns_adapters()` | Daftar adapter jaringan & konfigurasi DNS |
| `defender_scan.rs` | 643 | `get_status()` | Status Microsoft Defender |

### Referensi Non-Spawn (Tidak Termasuk Beban Proses)
- `monitor.rs`: definisi helper `run_hidden_powershell` (L218) dan `run_hidden_powershell_with_stdin` (L281), termasuk pembersihan `PSModulePath` PowerShell 7 dan uji unit (L1289).
- `sysbin.rs`: resolver jalur absolut `<SystemRoot>\System32\WindowsPowerShell\v1.0\powershell.exe` (L43–49).
- `active_shield.rs`: pencocokan string `"powershell.exe"` / `"pwsh.exe"` untuk deteksi LOLBin & unit test (L81, L478–495) — tidak menjalankan PowerShell.

## 3. Prioritas Migrasi ke Win32 Native

Urutan disusun berdasarkan **dampak performa**, **frekuensi panggilan**, dan **pengurangan permukaan risiko command-line/policy**.

### P0 — Jalur Panas & Sensitif Keamanan (Target Pertama)
1. **Verifikasi Authenticode (`WinVerifyTrust` + `CryptQueryObject`)**
   - Mengganti 3 panggilan: `security.rs` L896 (`query_startup_signatures`), L1572 (`scan_suspicious_processes`), L2145 (`inspect_file_security`).
   - Dampak: menghapus startup `powershell.exe` paling lambat saat audit startup/proses/scan file, lebih cepat dan tahan policy PowerShell Constrained Language.
2. **Adapter DNS & Gateway (`GetAdaptersAddresses` via `iphlpapi`)**
   - Mengganti 2 panggilan: `network_shield.rs` L494 (`fetch_active_dns_adapters`) dan `security.rs` L1985 (`get_network_diagnostics`).
   - Dampak: pembacaan instan tanpa spawn subprocess.
3. **Firewall Rules (`INetFwPolicy2` COM)**
   - Mengganti 3 panggilan: `security.rs` L2310 (`list_firewall_blocks`), L2407 (`block_app_firewall`), L2442 (`unblock_app_firewall`).
   - Dampak: menghilangkan overhead PowerShell saat menambah/menghapus blokir dan menghindari risiko quoting argumen.

### P1 — Enumerasi Sistem & Audit Periodik
4. **Windows Event Log (`EvtQuery` / `wevtapi`)**
   - Mengganti `security.rs` L2041 (`list_system_events`) dan sebagian `tools.rs` L2205 (`get_stability_report`).
5. **Scheduled Tasks (`ITaskService` COM)**
   - Mengganti `security.rs` L1681 (`list_scheduled_tasks`).
6. **Hardening Batch & Defender Status (Registry + WMI COM)**
   - Mengganti `hardening.rs` L519 (sebagian besar cek sudah bisa memakai Registry/WMI COM langsung: `GetLocalGroup` via `NetLocalGroupGetMembers`, HotFix via `Microsoft.Update.Session` atau WMI `Win32_QuickFixEngineering`) dan `defender_scan.rs` L643 (`MSFT_MpComputerStatus` via WMI COM atau `MpClient` read-only).

### P2 — Diagnostik Jarang Dipakai (Boleh Tetap PowerShell / WMI Bertahap)
7. **Hardware / Battery / Driver / RAM / Thermal (`tools.rs`)**
   - `get_hardware_spec` (L146), `get_disk_health` (L298), `get_device_driver_health` (L667), `fetch_static_ram_info` (L822), `get_battery_health` (L1914), `get_thermal_gpu_health` (L2041).
   - Dapat dimigrasikan bertahap ke `windows` crate (WMI `IWbemServices` / `DeviceIoControl` / `SetupDiGetClassDevs`) ketika ada kebutuhan latensi lebih rendah.
8. **WMI OEM Lenovo GameZone (`tools.rs` L1173, L1225, L1265)**
   - Frekuensi rendah dan spesifik perangkat; tetap aman dengan validasi enum ketat sebelum migrasi ke WMI COM.

## 4. Kriteria Selesai per Migrasi
- Tidak ada regresi skema JSON/struct yang dikirim ke frontend.
- Tetap graceful saat dijalankan tanpa hak Administrator.
- Menghapus ketergantungan `powershell.exe` secara penuh untuk fungsi tersebut serta menambahkan unit test parsing/error handling.
- Tetap menjaga kebijakan `CREATE_NO_WINDOW` untuk subprocess tersisa yang masih membutuhkan `powershell.exe`.
