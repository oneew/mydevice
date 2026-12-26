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
| D7 | 2026-12-26 | Nama produk final, identifier Tauri, dan kebijakan updater fork | **Menunggu keputusan** |
| D8 | 2026-12-26 | Fitur AI: mulai dari MCP server stdio read-only sebelum panel assistant | Diterima (rencana) |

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

### D7 — Yang perlu diputuskan sebelum rilis (pending)
- Nama produk (mis. "MyDevice Sandiman" / nama lain) dan ikon.
- Identifier Tauri (mis. `id.sandiman.mydevice`) agar tidak bentrok dengan upstream.
- Updater: (a) nonaktifkan, (b) ganti endpoint ke repo pribadi + generate keypair minisign sendiri, (c) biarkan mengarah ke upstream (tidak disarankan: bisa menimpa fork dengan rilis upstream).
- Repo hosting pribadi (GitHub private / Git server lokal) untuk remote `origin`.
