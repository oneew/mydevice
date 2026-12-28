# 07 — Log Keputusan Desain (ADR)

Format singkat: ID, tanggal, keputusan, status, alasan, konsekuensi.

| ID | Tanggal | Keputusan | Status |
|---|---|---|---|
| D1 | 2026-12-26 | Fork pribadi dari `mosyahi/mydevice` v3.2.0, bukan kontribusi PR ke upstream | Diterima |
| D2 | 2026-12-26 | Target platform Windows saja (x64) | Diterima |
| D3 | 2026-12-26 | Persona utama: **Sandiman / tim IT-keamanan** (Opsi A), bukan orang awam kantor | Diterima |
| D4 | 2026-12-26 | Integrasi AI bersifat opsional: offline-first, BYOK / lokal (MCP read-only, Ollama), default mati, redaksi sebelum kirim | Diterima |
| D5 | 2026-12-26 | Lisensi tetap MIT + atribusi upstream | Diterima |
| D6 | 2026-12-26 | Toolchain dipasang lewat skrip `scripts/setup-toolchain.ps1` (winget: rustup + VS Build Tools VCTools) | Diterima |
| D7 | 2026-12-26 | Produk **SandiDesk** (tagline "Meja Kerja Sandiman"), identifier `io.github.oneew.sandidesk`, updater upstream dinonaktifkan | Diterima |
| D8 | 2026-12-26 | Fitur AI: mulai dari MCP server stdio read-only sebelum panel assistant | Diterima (rencana) |
| D9 | 2026-12-26 | Data fork dipisah di `%LOCALAPPDATA%\SandiDesk\`; Evidence Pack, Baseline, Audit Trail, dan laporan disimpan lokal di sana | Diterima |

## Detail

### D1 — Fork pribadi
Repo upstream tetap utuh; semua perubahan fork di `C:\Users\Administrator\mydevice-sandiman`.
Konsekuensi: `origin` perlu diganti ke repo pribadi; tidak perlu mengikuti review upstream; tetap disarankan mengikuti disiplin `AGENTS.md`.

### D2 — Windows saja
Semua fitur memanfaatkan API Windows (Win32/PDH, Registry, Credential Manager, firewall, winget). Dukungan Linux (PR upstream #22) tidak diadopsi.

### D3 — Persona Sandiman (Opsi A)
Fitur teknis lanjutan boleh tampil (audit, evidence, hardening, deteksi). Tidak ada kewajiban menyederhanakan UI untuk orang awam. Fokus nilai: **bukti, baseline/drift, audit trail, checklist, aturan alert, IOC lokal, integrasi AI**.

### D4 — Integrasi AI opsional
Tidak ada telemetry atau upload otomatis. Data keluar hanya saat user menekan aksi setelah pratinjau/redaksi. API key di Windows Credential Manager. Lihat `04-integrasi-ai.md`.

### D5 — Lisensi
MIT mewajibkan sertakan copyright & izin; jangan hapus `LICENSE`/atribusi. Boleh menambah copyright fork.

### D7 — Identitas SandiDesk & updater nonaktif
- **Nama produk:** SandiDesk; judul window `SandiDesk - Meja Kerja Sandiman`; tagline "Meja Kerja Sandiman".
- **Kode:** package npm `sandidesk`, crate Rust `sandidesk` (`sandidesk_lib`), identifier Tauri `io.github.oneew.sandidesk`. Tidak bentrok dengan instalasi upstream.
- **Atribusi:** footer/Help menyebut fork pribadi MyDevice (MIT); link GitHub/issues mengarah ke `oneew/mydevice`, Saweria dan statistik komunitas upstream dihapus dari UI.
- **Ikon:** diganti ikon kustom SandiDesk (perisai + prompt `>_`) untuk semua ukuran `src-tauri/icons/` dan `public/logo.png` (polish commit `694567f`).
- **Updater upstream dihapus total** (commit `8455d4f`, dilanjutkan polish `694567f`):
  - `tauri-plugin-updater` + `@tauri-apps/plugin-updater` dihapus dari dependensi;
  - `plugins.updater` dan `createUpdaterArtifacts` dihapus dari `tauri.conf.json`;
  - izin `updater:default` dihapus dari `capabilities/default.json`;
  - `check_github_updates` mengembalikan pesan "diperbarui manual" tanpa jaringan;
  - state/tombol update di `App.tsx`/`Titlebar.tsx` dihapus.
- **Konsekuensi:** rilis fork diperbarui manual. Bila nanti ingin auto-update, buat endpoint + keypair minisign milik fork sendiri; jangan pakai pubkey/endpoint upstream.

### D9 - Pemisahan data lokal fork
Data fitur fork disimpan di `%LOCALAPPDATA%\SandiDesk\`:

- `audit\actions-YYYY-MM.jsonl` - Audit Trail append-only (bulan mengikuti UTC pada `ts`);
- `baselines\b-YYYYMMDD-HHMMSS.json` - Baseline Snapshot;
- `evidence\EP-YYYYMMDD-HHMMSS\` - Evidence Pack (`report.html`, `data.json`, `manifest.json`, `manifest.sha256`);
- `reports\` - ekspor laporan (diff baseline, audit CSV/JSON, laporan kesehatan, CSV proses/koneksi/startup, riwayat USB) dan Incident Report gabungan di `reports\incident\IR-YYYYMMDD-HHMMSS\` (`incident.html`, `incident.json`, `manifest.json`, `manifest.sha256`).
- `hardening\` - backup perubahan registry hardening (`backups.json`) + referensi kebijakan (`reference.txt`).
- `alerts\` - konfigurasi aturan alert (`rules.json`).
- `ioc\` - watchlist IOC lokal (`watchlist.json`).
- `templates\` - template kop/footer laporan (`report.json`).

Konsekuensi: data fork tidak bercampur dengan data upstream `%LOCALAPPDATA%\MyDevice\`; folder dibuat otomatis saat fitur pertama kali dipakai. Tidak ada telemetry atau unggahan otomatis.

### D lainnya — masih terbuka
- Repo hosting pribadi sudah dibuat: `https://github.com/oneew/mydevice`.
- Keputusan API key AI / penyedia saat Fase 4 dimulai.
- (Selesai) Desain ikon pengganti, pembersihan plugin updater, audit link Saweria/upstream, dan Incident Report gabungan - polish commit `694567f`.
