# 04 — Desain Integrasi AI

Tujuan: aplikasi bisa "terhubung ke AI" (opencode, Claude Desktop, ChatGPT, Ollama/LM Studio, dsb.) **tanpa mengorbankan prinsip offline-first**.

## Prinsip & batasan

1. **Default mati** — tidak ada koneksi AI sebelum user mengaktifkan & mengonfigurasi.
2. **Opt-in eksplisit per pengiriman** — data hanya dikirim saat user menekan aksi (mis. "Kirim ringkasan ke AI"), tidak ada background upload.
3. **BYOK / lokal** — API key milik user disimpan di Windows Credential Manager (perluas `cred_store.rs`, target baru mis. `MyDevice:ai_api_key`), atau pakai server lokal (Ollama/LM Studio di `127.0.0.1`).
4. **Redaksi** — sebelum data dikirim: mask serial, IP/MAC, hostname, username (reuse Screenshot Mode); tampilkan pratinjau konteks yang akan dikirim.
5. **Konteks hemat token** — kirim ringkasan terstruktur (JSON terpilih), bukan dump mentah.
6. **Tanpa tool destruktif** — AI hanya membaca; aksi mengubah sistem tetap manual di UI.

## Tiga lapisan integrasi (urutan implementasi)

### Lapisan 1 — MCP Server Lokal (`mydevice-mcp`) — rekomendasi pertama

Server MCP (Model Context Protocol) lokal yang bisa dipakai **opencode, Claude Desktop, Cursor, ChatGPT desktop (jika mendukung MCP)**.

- Bentuk: binary Rust kecil (modul/bin baru, atau subcommand `mydevice.exe --mcp`) dengan transport **stdio** (paling aman, tanpa port).
- Sumber data: file lokal (telemetry history, baseline, audit log, settings) + fungsi audit/snapshot yang diekstrak ke library bersama, atau baca cache snapshot saat app berjalan.
- Tools awal (read-only):
  - `get_system_snapshot` — CPU/RAM/disk/GPU/suhu/baterai terkini.
  - `get_processes` — daftar proses teratas (bisa filter).
  - `get_network_connections` — koneksi + listen port.
  - `run_security_audit_summary` — ringkasan audit (atau baca hasil terakhir).
  - `get_startup_items`, `get_baseline_diff`, `get_audit_trail`, `get_active_shield_findings`.
  - `export_evidence_pack` — hasilkan paket bukti (opsional, dengan redaksi).
- **Tanpa tool aksi** (kill/blokir/hapus) di versi awal; kalau nanti ditambah, wajib flag `--allow-actions` + konfirmasi di app.
- Output: teks/Markdown ringkas + JSON opsional.

Keuntungan: pemisahan bersih, AI client yang sudah mendukung MCP langsung bisa "melihat" kondisi PC, tanpa app perlu chat UI sendiri.

### Lapisan 2 — AI Assistant di dalam App (BYOK / lokal)

Panel chat di halaman baru (mis. `AssistantPage` / sub-tab Tools) atau modal.

- Provider yang didukung:
  - **OpenAI-compatible** (`base_url` + `model` + `api_key`) → OpenAI, OpenRouter, Groq, dsb.
  - **Anthropic** (opsional).
  - **Ollama / LM Studio** (`http://127.0.0.1:11434/v1`) — tanpa key, 100% lokal.
- Alur: pilih konteks (snapshot, audit, baseline diff, evidence) → pratinjau + redaksi → tombol kirim → tampilkan jawaban → opsi "ringkasan ke laporan".
- Simpan riwayat chat lokal saja (`%LOCALAPPDATA%\MyDevice\ai\chats\`), bisa dihapus.
- Prompt template berguna: "Jelaskan temuan audit keamanan ini untuk laporan dinas", "Apa yang berubah sejak baseline dan apakah mencurigakan?", "Susun rekomendasi hardening".
- Backend: modul `ai.rs`, pakai `reqwest` yang sudah ada; batasi endpoint (`https_only(true)` kecuali `localhost` untuk Ollama), timeout, log permintaan keluar ke audit trail (tanpa isi sensitif).

### Lapisan 3 — Local HTTP API (opsional, nanti)

- Server `127.0.0.1:<port>` dengan token acak per sesi di file lokal, untuk integrasi tools lain (mis. skrip PowerShell milik sandiman, dashboard lokal).
- Tidak wajib jika Lapisan 1 & 2 sudah cukup.

## Keamanan & privasi

- Jangan pernah mengirim data tanpa pratinjau user; default redaksi ON.
- API key hanya di Credential Manager; tidak pernah ditulis ke settings JSON / log.
- Tidak ada telemetry pemakaian.
- Audit trail mencatat event "AI request sent" (provider, ukuran konteks) tanpa isi.
- Untuk lingkungan sensitif: rekomendasikan Ollama lokal atau MCP read-only saja.

## Diagram alur (ringkas)

```
[MyDevice App (Rust)] --data lokal--> [MCP server stdio] <---> [AI client: opencode/Claude]
         |
         +--(opt-in, preview+redaksi)--> [Provider HTTPS / Ollama lokal] <--> [Panel Assistant]
```

## Langkah implementasi awal (Fase 4)

1. Ekstrak fungsi pembaca data (snapshot/proses/koneksi/audit/baseline) agar bisa dipakai tanpa Tauri runtime.
2. Buat binary/command `--mcp` dengan JSON-RPC MCP (stdio): implementasi `initialize`, `tools/list`, `tools/call`.
3. Tambah halaman Settings untuk aktivasi MCP + panduan konfigurasi client; tulis contoh config opencode/Claude Desktop.
4. (Lapisan 2) `cred_store` target AI key + halaman Assistant + preview redaksi.
