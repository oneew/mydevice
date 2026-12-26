# 02 — Arsitektur Kode

Peta cepat supaya sesi baru / kontributor langsung tahu di mana harus menyentuh kode.

## Stack & versi

| Lapisan | Teknologi |
|---|---|
| Shell desktop | Tauri v2 (`tauri 2.13.1`), plugin: dialog, opener, notification, global-shortcut, single-instance, updater, process |
| Backend | Rust (edition 2021), `sysinfo`, `winreg`, `reqwest` (rustls/native-tls), `tokio`, `rayon`, `blake3`, `sha2`, `sha1`, `md-5`, `trash`, `chrono`, `serde` |
| Frontend | React 18, TypeScript, Vite 6, Tailwind CSS v4, `lucide-react` |
| Target | Windows x64 (NSIS + MSI) |

## Struktur folder

```
mydevice-sandiman/
├─ AI-HANDOFF.md            ← titik masuk sesi AI
├─ AGENTS.md                ← aturan engineering upstream (+ catatan fork)
├─ docs/fork/               ← dokumen kerja fork ini
├─ scripts/setup-toolchain.ps1
├─ src/                     ← frontend React/TS
│  ├─ api.ts                ← wrapper invoke() semua Tauri command
│  ├─ types.ts              ← tipe data bersama
│  ├─ App.tsx               ← routing tab, settings, updater, tray events
│  ├─ utils/{format,i18n}.ts
│  ├─ pages/                ← Dashboard, Processes, Storage, Security, HardwareHealth, Tools, Settings, Help
│  └─ components/           ← Sidebar, Titlebar, CommandPalette, WidgetHud, DiagnoseModal, HistoryChart24h, dll.
└─ src-tauri/
   ├─ Cargo.toml, Cargo.lock, tauri.conf.json, build.rs
   ├─ capabilities/{default,widget}.json   ← izin Tauri per window
   └─ src/                  ← backend Rust (lihat tabel modul)
```

## Modul backend (src-tauri/src)

| File | Tanggung jawab utama |
|---|---|
| `main.rs` | entrypoint → `mydevice_lib::run()` |
| `lib.rs` (~1740 baris) | setup app, tray menu, global shortcut, single instance, **registrasi semua command** (`generate_handler!` di sekitar baris 1631), `ensure_main_window()` gate, command kecil (window/tray/settings/language/notification) |
| `monitor.rs` | snapshot sistem (CPU/RAM/disk/net/GPU/proses), cache `MonitorState`, kill process, `run_hidden_powershell` (+ `_with_stdin`), admin check |
| `win_telemetry.rs` | native Win32/PDH: sensor ACPI, GPU/VRAM via registry, battery via `powrprof`, ShellExecuteW, elevasi runas |
| `storage.rs` | cleaner (kategori aman), disk analyzer, duplicate finder (BLAKE3+rayon), dev junk, installed apps, uninstall, move-to-trash, `uninstall_app`, `upgrade_winget_app`, file-lock guard |
| `security.rs` | audit keamanan Windows (Defender, firewall, BitLocker, update, SmartScreen, UAC, CFA, dll.), startup items (registry + startup folder), network connections, suspicious process scan, firewall block per-app, hosts file inspect/clean, DNS status/preset, VirusTotal lookup (BYOK), keystore VT |
| `active_shield.rs` | sensor real-time: LOLBin/Temp execution, outbound C2/port, integritas hosts BLAKE3, ARP/MITM gateway, akses kamera/mic |
| `network_shield.rs` | diagnostik jaringan, LAN scan (ARP via `iphlpapi`/UDP), DNS, routing |
| `tools.rs` | hardware spec, S.M.A.R.T./disk health, battery health, thermal/GPU health, stability report, power plans, OEM thermal (Lenovo), privacy tweaks HKCU (14), autostart, quick actions, export HTML report, cek update GitHub, statistik komunitas |
| `history.rs` | ring buffer telemetry 24 jam (persist ~90 KB) |
| `diagnostics.rs` | quick diagnostics report |
| `file_lock.rs` | cari proses yang mengunci file |
| `cred_store.rs` | baca/tulis secret ke Windows Credential Manager (target `MyDevice:virustotal_api_key`) |
| `sysbin.rs` | resolusi path absolut exe sistem (System32, PowerShell, winget, nvidia-smi, explorer) + guard path tak aman |
| `tray_icon.rs` | render ikon tray 32×32 (badge suhu/CPU) |
| `i18n.rs` | helper `tr(id, en)` dan `is_en()` untuk pesan backend |
| `models.rs` | semua struct serde (request/response command) |

## Frontend

- **Navigasi** (`src/components/Sidebar.tsx`): `dashboard`, `processes`, `storage`, `security`, `health` (Hardware Health), `tools`, `help`; tab tersembunyi: `settings`, `widget`.
- **Halaman besar**: `DashboardPage`, `ProcessesPage`, `StoragePage`, `SecurityPage` (terbesar ~116 KB, banyak sub-tab), `HardwareHealthPage`, `ToolsPage`, `SettingsPage`, `HelpPage`.
- **Komponen kunci**: `Titlebar.tsx` (frameless, tombol update, alert center), `CommandPalette.tsx` (Ctrl+K), `WidgetHud.tsx` (mini HUD), `DiagnoseModal.tsx`, `HistoryChart24h.tsx`, `Toast.tsx`.
- **Pola komunikasi**: `src/api.ts` → `invoke<T>("nama_command", { arg })` → command Rust → hasil serde JSON. Event backend→frontend: `mydevice://visibility`, dll.

## Menambah fitur baru (checklist)

1. **Model** — tambah struct di `models.rs` (derive `Serialize, Deserialize`) + tipe di `src/types.ts`.
2. **Backend** — taruh fungsi di modul yang relevan atau modul baru (`mod` di `lib.rs`). Untuk command Tauri:
   - command privileged: panggil `ensure_main_window(&window)?` di awal (pola `#[tauri::command] async fn foo(window: tauri::WebviewWindow, ...)`).
   - aksi yang mengubah sistem: validasi input (path absolut, blokir UNC/control char/reparse), pakai `sysbin::system32_exe(...)`, `Command` arg array (bukan shell string).
   - pesan error/sukses dwibahasa via `i18n::tr(...)`.
3. **Registrasi** — tambahkan nama command di `tauri::generate_handler![...]` (`lib.rs`).
4. **Frontend API** — tambah wrapper di `src/api.ts`; UI di halaman yang sesuai; string ID/EN di `src/utils/i18n.ts`.
5. **Capability** — jika butuh plugin Tauri baru, edit `capabilities/default.json` (least privilege; jangan longgar tanpa alasan).
6. **Test** — unit test Rust di `#[cfg(test)] mod tests` modul terkait; `cargo test --lib`; `npm run build`.
7. **Dokumen** — update `docs/fork/` bila ada keputusan/fitur baru; CHANGELOG untuk rilis.

## Lokasi data lokal (runtime)

- `%LOCALAPPDATA%\MyDevice\` — cache statistik komunitas, laporan battery, config/settings (lihat `App.tsx` localStorage key + path di Rust).
- Registry: `HKCU\Software\Microsoft\Windows\CurrentVersion\Run` (nilai `MyDevice`, opt-in autostart), tweak privacy HKCU, dsb.
- Credential Manager: target `MyDevice:virustotal_api_key`.

## Keamanan yang sudah ada (jangan di-regress)

- CSP ketat di `tauri.conf.json`; opener whitelist; capability terpisah untuk widget.
- `sysbin.rs` path absolut; `is_unsafe_unc_or_control_path`; guard reparse point; penolakan UNC/device path.
- `run_hidden_powershell_with_stdin` untuk data user (hindari injeksi & masalah encoding).
- `ensure_main_window` untuk command privileged; validasi `looks_like_winget_package_id`, allowlist startup, dsb.

## Utang teknis yang diketahui

- PowerShell masih dipakai di beberapa fitur (kandidat migrasi native).
- `App.tsx` dan beberapa halaman sangat besar (60–125 KB) — pertimbangkan pecah saat menyentuh area itu.
- Updater & identifier masih milik upstream (perlu keputusan fork).
