# 02 — Arsitektur Kode

Peta cepat supaya sesi baru / kontributor langsung tahu di mana harus menyentuh kode.

## Stack & versi

| Lapisan | Teknologi |
|---|---|
| Shell desktop | Tauri v2 (`tauri 2.13.1`), plugin: dialog, opener, notification, global-shortcut, single-instance, process |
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
│  ├─ types.ts              ← tipe data bersama + tipe workbench Fase 2
│  ├─ App.tsx               ← routing tab, settings, tray events (updater check dihapus)
│  ├─ utils/{format,i18n}.ts
│  ├─ pages/                ← Dashboard, Processes, Storage, Security, HardwareHealth, Evidence, Tools, Settings, Help
│  └─ components/           ← Sidebar, Titlebar, CommandPalette, WidgetHud, DiagnoseModal, HistoryChart24h, dll.
└─ src-tauri/
   ├─ Cargo.toml, Cargo.lock, tauri.conf.json, build.rs
   ├─ capabilities/{default,widget}.json   ← izin Tauri per window
   └─ src/                  ← backend Rust (lihat tabel modul)
```

## Modul backend (src-tauri/src)

| File | Tanggung jawab utama |
|---|---|
| `main.rs` | entrypoint → `sandidesk_lib::run()` |
| `lib.rs` (~1966 baris) | setup app, tray menu, global shortcut, single instance, **registrasi semua command** (`generate_handler!` di bagian akhir), `ensure_main_window()` gate, command kecil + command workbench Fase 2, instrumentasi `audit_log::record(...)` di wrapper aksi |
| `paths.rs` | lokasi data fork `%LOCALAPPDATA%\SandiDesk\` (`audit`, `baselines`, `evidence`, `reports`), helper waktu, `one_line`, `escape_html`, `is_safe_file_name`, `unique_file_path` |
| `audit_log.rs` | F3 Audit Trail: `AuditEntry` camelCase, append-only JSONL per bulan, query/filter, ekspor CSV/JSON |
| `baseline.rs` | F2 Baseline Snapshot (9 kategori) + drift diff + ekspor HTML/JSON; kategori gagal dicatat & dilewati |
| `evidence.rs` | F1 Evidence Pack: kumpulkan data, redaksi sebelum tulis, `report.html` + `data.json` + `manifest.json` + `manifest.sha256` |
| `incident.rs` | F8 Incident Report gabungan: Evidence Pack baru + Hardening + Baseline Drift + Audit Trail, `incident.html` + `incident.json` + manifest SHA-256 |
| `monitor.rs` | snapshot sistem (CPU/RAM/disk/net/GPU/proses), cache `MonitorState`, kill process, `run_hidden_powershell` (+ `_with_stdin`), admin check |
| `win_telemetry.rs` | native Win32/PDH: sensor ACPI, GPU/VRAM via registry, battery via `powrprof`, ShellExecuteW, elevasi runas |
| `storage.rs` | cleaner (kategori aman), disk analyzer, duplicate finder (BLAKE3+rayon), dev junk, installed apps, uninstall, move-to-trash, `uninstall_app`, `upgrade_winget_app`, file-lock guard |
| `security.rs` | audit keamanan Windows (Defender, firewall, BitLocker, update, SmartScreen, UAC, CFA, dll.), startup items (registry + startup folder), network connections, suspicious process scan, firewall block per-app, hosts file inspect/clean, DNS status/preset, VirusTotal lookup (BYOK), keystore VT |
| `active_shield.rs` | sensor real-time: LOLBin/Temp execution, outbound C2/port, integritas hosts BLAKE3, ARP/MITM gateway, akses kamera/mic |
| `network_shield.rs` | diagnostik jaringan, LAN scan (ARP via `iphlpapi`/UDP), DNS, routing |
| `tools.rs` | hardware spec, S.M.A.R.T./disk health, battery health, thermal/GPU health, stability report, power plans, OEM thermal (Lenovo), privacy tweaks HKCU (14), autostart, quick actions, export HTML report, `check_github_updates` (stub manual, tanpa jaringan), statistik komunitas |
| `history.rs` | ring buffer telemetry 24 jam (persist ~90 KB) |
| `diagnostics.rs` | quick diagnostics report |
| `file_lock.rs` | cari proses yang mengunci file |
| `cred_store.rs` | baca/tulis secret ke Windows Credential Manager (target `SandiDesk:virustotal_api_key`) |
| `sysbin.rs` | resolusi path absolut exe sistem (System32, PowerShell, winget, nvidia-smi, explorer) + guard path tak aman |
| `tray_icon.rs` | render ikon tray 32×32 (badge suhu/CPU) |
| `i18n.rs` | helper `tr(id, en)` dan `is_en()` untuk pesan backend |
| `models.rs` | semua struct serde (request/response command) |

## Frontend

- **Navigasi** (`src/components/Sidebar.tsx`): `dashboard`, `processes`, `health` (Hardware Health), `storage`, `security`, `workbench` (Bukti & Baseline), `tools`, `help`; tab tersembunyi: `settings`, `widget`.
- **Halaman besar**: `DashboardPage`, `ProcessesPage`, `StoragePage`, `SecurityPage` (terbesar ~116 KB, banyak sub-tab), `HardwareHealthPage`, `EvidencePage` (~1500 baris; sub-tab `evidence`, `baseline`, `audit`), `ToolsPage`, `SettingsPage`, `HelpPage`.
- **Komponen kunci**: `Titlebar.tsx` (frameless, alert center), `CommandPalette.tsx` (Ctrl+K, termasuk shortcut `nav_evidence`/`nav_baseline`/`nav_audit`), `WidgetHud.tsx` (mini HUD), `DiagnoseModal.tsx`, `HistoryChart24h.tsx`, `Toast.tsx`.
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

- `%LOCALAPPDATA%\SandiDesk\` — data fork:
  - `audit\actions-YYYY-MM.jsonl` — Audit Trail (append-only, per bulan UTC);
  - `baselines\b-YYYYMMDD-HHMMSS.json` — Baseline Snapshot;
  - `evidence\EP-YYYYMMDD-HHMMSS\` — Evidence Pack;
  - `reports\` — ekspor laporan/diff/audit;
  - `community_stats_cache.json` — cache statistik komunitas.
- `%LOCALAPPDATA%\MyDevice\` — sisa data upstream/legacy (cache, laporan battery lama) bila ada; jangan dihapus otomatis tanpa alasan.
- Registry: `HKCU\Software\Microsoft\Windows\CurrentVersion\Run` (opt-in autostart), tweak privacy HKCU, dsb.
- Credential Manager: target `SandiDesk:virustotal_api_key`; nilai API key tidak pernah ditulis ke JSON/audit trail.

## Keamanan yang sudah ada (jangan di-regress)

- CSP ketat di `tauri.conf.json`; opener whitelist; capability terpisah untuk widget; izin `updater:default` sudah dihapus.
- `sysbin.rs` path absolut; `is_unsafe_unc_or_control_path`; guard reparse point; penolakan UNC/device path.
- `run_hidden_powershell_with_stdin` untuk data user (hindari injeksi & masalah encoding).
- `ensure_main_window` untuk command privileged; validasi `looks_like_winget_package_id`, allowlist startup, dsb.
- Evidence/diff HTML meng-escape semua teks dinamis; nama file/direktori Evidence Pack & Baseline divalidasi anti-traversal; Audit Trail tidak menyimpan nilai API key dan hanya bisa dibaca/diekspor.

## Utang teknis yang diketahui

- PowerShell masih dipakai di beberapa fitur (kandidat migrasi native).
- `App.tsx` dan beberapa halaman sangat besar (60-125 KB) - pertimbangkan pecah saat menyentuh area itu.
- `get_github_community_stats` masih ada di backend (mengarah ke `oneew/mydevice`) tetapi tidak lagi dipanggil otomatis oleh UI; bisa dihapus bila tidak diperlukan.
- `origin` = `https://github.com/oneew/mydevice` (repo fork pribadi).
