# 03 — Spesifikasi Fitur Opsi A (Persona Sandiman)

**Visi:** MyDevice Sandiman Edition = pusat kerja sandiman di PC Windows: monitoring, audit, evidence, hardening, dan asisten AI opsional — semuanya lokal.

Prinsip desain fitur:
- Offline-first, tanpa telemetry.
- Evidence harus bisa diverifikasi (hash, timestamp, metadata).
- Aksi yang mengubah sistem: reversible bila mungkin, tercatat di audit trail, ada konfirmasi.
- Tidak ada upload data otomatis; integrasi AI hanya atas permintaan user (lihat `04-integrasi-ai.md`).

Kode fitur: `F#`; prioritas: **P0** = inti segera, **P1** = berikutnya, **P2** = pengembangan lanjut.

---

## F1 — Paket Bukti / Evidence Pack (P0)

**Masalah:** laporan saat ini hanya satu file HTML (`export_health_report`); sandiman butuh bundel bukti yang rapi dan terverifikasi.

**Fitur:**
- Tombol "Buat Paket Bukti" → menghasilkan folder/zip di `%LOCALAPPDATA%\MyDevice\reports\evidence-YYYYMMDD-HHMMSS\`:
  - `report.html` (laporan kesehatan + audit keamanan, print-friendly untuk PDF)
  - `data.json` (snapshot sistem, audit, daftar startup, port, ringkasan temuan)
  - `manifest.json` (timestamp UTC, versi app, hostname, opsi redaksi, daftar file + SHA-256)
  - `manifest.sha256` (checksum manifest)
- **Mode redaksi** (pakai ulang konsep Screenshot Mode): mask serial number, IPv4, MAC, hostname, username; toggle saat ekspor.
- Input metadata opsional: nama pemeriksa / unit / nomor laporan.

**Acceptance:** folder terbentuk lengkap, hash cocok, UI ID/EN, tidak ada jaringan dipakai.

## F2 — Baseline Snapshot & Drift Diff (P0)

**Masalah:** mendeteksi perubahan sistem (tampering/drift) butuh pembanding.

**Fitur:**
- "Ambil Baseline" → JSON di `%LOCALAPPDATA%\MyDevice\baselines\b-YYYYMMDD-HHMMSS.json` berisi: startup items, scheduled tasks, hosts file (hash + isi), listening ports, firewall rules (blokir buatan app + ringkasan), installed apps, privacy tweaks state, power plan, ringkasan audit keamanan.
- "Bandingkan dengan Baseline": tampilkan tabel **Added / Removed / Changed** per kategori; ekspor HTML/JSON; badge peringatan bila ada drift.
- Pilih baseline acuan (terbaru/tertentu), hapus baseline.
- Deteksi drift bisa dipakai oleh Custom Alert Rules (F5).

**Acceptance:** diff akurat untuk hal-hal yang berubah (tambah/ubah startup, hosts, port listen baru), tidak crash bila data hilang.

## F3 — Audit Trail Aktivitas Lokal (P0)

**Masalah:** aksi penting (blokir firewall, kill proses, hapus startup, tweak registry, clean, uninstall, upgrade winget, ganti power plan) tidak punya jejak.

**Fitur:**
- Log append-only JSONL: `%LOCALAPPDATA%\MyDevice\audit\actions-YYYY-MM.jsonl` — `{ts, action, target, params_ringkas, result, elevated, app_version}`.
- Helper di Rust `audit_log::record(...)`; panggil dari command aksi (bukan dari UI saja).
- Halaman/panel "Riwayat Aktivitas" (bisa sub-tab di Security atau Tools): filter tanggal/aksi, pencarian, ekspor CSV/JSON.
- Jangan mencatat rahasia (API key, isi file).

**Acceptance:** semua aksi privileged tercatat; log tidak bisa diedit dari UI (hanya baca/ekspor); tidak membengkak tak terkendali (rotasi per bulan).

## F4 — Hardening Checklist (P1)

**Masalah:** sandiman butuh daftar periksa hardening yang bisa dieksekusi & dibuktikan.

**Fitur:**
- Checklist dengan item berstatus otomatis (reuse cek `security.rs`): UAC max, Windows Defender aktif + update definisi, firewall aktif semua profil, BitLocker/Device Encryption, Secure Boot, TPM, SMBv1 nonaktif, RDP nonaktif (atau NLA), autorun nonaktif, SmartScreen, Windows Update terbaru, akun admin minimal, Windows Recall/clipboard cloud sesuai kebijakan, dll.
- Tiap item: status (OK/Rekomendasi/Gagal/Unknown), penjelasan singkat, tombol "Perbaiki" hanya untuk item aman & reversibel (mis. registry HKCU/HKLM yang teruji) — item berisiko tinggi hanya panduan.
- Skor hardening + ekspor bagian dari Evidence Pack (F1).
- Referensi kebijakan bisa dikonfigurasi user (teks bebas) — tidak hardcode regulasi tertentu.

**Acceptance:** status akurat di Windows 11 uji, tombol perbaiki idempoten, semua perubahan tercatat di F3.

## F5 — Custom Alert Rules (P1)

**Masalah:** alert saat ini fixed threshold di setting; sandiman butuh aturan sendiri.

**Fitur:**
- Aturan JSON di settings: kondisi (CPU %, RAM %, suhu, disk C free, baterai, proses baru dari path Temp/Downloads, port listen baru, perubahan hosts, perubahan startup, drift baseline) + durasi + cooldown + aksi (toast, log ke audit trail, suara opsional).
- Evaluasi di backend loop (sudah ada loop tray 3 detik + snapshot cache) tanpa polling berat.
- Preset bawaan (mis. "proses baru dari Temp", "port listen tak dikenal").

**Acceptance:** aturan tersimpan permanen, tidak spam (cooldown), evaluasi < 1 ms overhead.

## F6 — IOC Watchlist Lokal (P1)

**Masalah:** daftar indikator (hash/nama file/port/IP) dari sumber terpercaya ingin dicek lokal.

**Fitur:**
- Impor CSV/JSON manual: `sha256`, `filename` (opsional), `port`, `remote_ip`, `note`.
- Dipakai saat scan proses (`scan_suspicious_processes`), file scan, dan koneksi jaringan; tampilkan kategori "Watchlist match".
- Offline total; tidak ada auto-download; peringatan bahwa daftar pengguna sendiri tidak menjamin.

**Acceptance:** impor tervalidasi (format, max size), cocok untuk hash SHA-256 file proses & IP remote.

## F7 — Template Laporan & PDF (P1)

- HTML report diberi template cetak (header instansi/nama pemeriksa/tanggal opsional) + CSS `@media print` → user bisa Save as PDF dari browser print (via WebView).
- Ekspor CSV daftar proses / koneksi / startup.

## F8 — Utilitas Sandiman (P2, kumpulan ide)

- Kalkulator hash file/teks (SHA-256, SHA-1, MD5, BLAKE3) & bandingkan dua hash.
- Encode/decode Base64/Hex/URL ringan (offline).
- Ekspor inventaris host (hardware+OS+software+IP) JSON/CSV.
- Ringkasan Windows Update terakhir & status restart pending.
- (Evaluasi nanti; jangan ada fitur destroy seperti secure-erase.)

## F9 — AI Bridge (Fase 4, lihat detail di `04-integrasi-ai.md`)

- MCP server lokal read-only tools (snapshot, audit, events, baseline diff, laporan).
- BYOK / Ollama assistant panel di app: "jelaskan temuan audit ini", "buat ringkasan laporan", "apa yang berubah sejak baseline".

---

## Ringkasan prioritas

| Kode | Fitur | Prioritas | Fase | Ketergantungan |
|---|---|---|---|---|
| F1 | Evidence Pack | P0 | 2 | `export_health_report`, redaksi |
| F2 | Baseline Snapshot & Diff | P0 | 2 | fungsi gathering di security/storage |
| F3 | Audit Trail lokal | P0 | 2 | semua command aksi |
| F4 | Hardening Checklist | P1 | 3 | `security.rs` checks |
| F5 | Custom Alert Rules | P1 | 3 | snapshot loop, F2 |
| F6 | IOC Watchlist | P1 | 3 | scan proses/koneksi |
| F7 | Template laporan & CSV | P1 | 3 | F1 |
| F8 | Utilitas tambahan | P2 | 5 | — |
| F9 | AI Bridge | P1/P2 | 4 | MCP server |
