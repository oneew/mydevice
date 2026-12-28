# 03 — Spesifikasi Fitur Opsi A (Persona Sandiman)

**Visi:** SandiDesk (fork pribadi MyDevice) = pusat kerja sandiman di PC Windows: monitoring, audit, evidence, hardening, dan asisten AI opsional — semuanya lokal.

Prinsip desain fitur:
- Offline-first, tanpa telemetry.
- Evidence harus bisa diverifikasi (hash, timestamp, metadata).
- Aksi yang mengubah sistem: reversible bila mungkin, tercatat di audit trail, ada konfirmasi.
- Tidak ada upload data otomatis; integrasi AI hanya atas permintaan user (lihat `04-integrasi-ai.md`).

Kode fitur: `F#`; prioritas: **P0** = inti segera, **P1** = berikutnya, **P2** = pengembangan lanjut.

---

## F1 — Paket Bukti / Evidence Pack (P0) — ✅ selesai Fase 2

**Masalah:** laporan saat ini hanya satu file HTML (`export_health_report`); sandiman butuh bundel bukti yang rapi dan terverifikasi.

**Fitur (implementasi):**
- Tombol "Buat Paket Bukti" → folder `%LOCALAPPDATA%\SandiDesk\evidence\EP-YYYYMMDD-HHMMSS\` (tanpa zip):
  - `report.html` (laporan print-friendly: ringkasan, hardware, audit keamanan, startup, tasks, jaringan, hosts, aplikasi, privasi & power, baseline, audit trail terbaru; semua teks di-escape)
  - `data.json` (data mentah yang sudah diredaksi + metadata pemeriksa)
  - `manifest.json` (timestamp UTC, versi app, metadata pemeriksa, opsi redaksi, daftar file + ukuran + SHA-256)
  - `manifest.sha256` (SHA-256 dari `manifest.json`)
- **Mode redaksi sebelum ditulis:** hostname, username, nomor seri perangkat, alamat IP/MAC (4 toggle, default aktif) diterapkan ke `report.html` dan `data.json`.
- Input metadata: referensi kasus, pemeriksa, instansi/unit, catatan pemeriksa.
- UI sub-tab **Evidence Pack** di halaman "Bukti & Baseline": form, hasil paket terakhir, daftar paket tersimpan, tombol buka folder/file. Command: `generate_evidence_pack`, `list_evidence_packs`.

**Acceptance (terpenuhi):** folder lengkap, SHA-256 manifest & file cocok, redaksi terbukti saat runtime, HTML ter-escape, UI ID/EN, tanpa jaringan.

## F2 — Baseline Snapshot & Drift Diff (P0) — ✅ selesai Fase 2

**Masalah:** mendeteksi perubahan sistem (tampering/drift) butuh pembanding.

**Fitur (implementasi):**
- "Ambil Snapshot Baseline" → JSON di `%LOCALAPPDATA%\SandiDesk\baselines\b-YYYYMMDD-HHMMSS.json` berisi kategori: startup, scheduled tasks, hosts (hash + isi), listening ports, firewall rules SandiDesk, installed apps, privacy tweaks, power plan, security checks.
- Kategori yang gagal dikumpulkan dicatat di `failedCategories` + `warnings` dan **dilewati** (tidak dihitung drift).
- "Bandingkan": acuan baseline vs kondisi live atau baseline lain; tampilkan **Added / Removed / Changed** per kategori; ekspor HTML/JSON ke `%LOCALAPPDATA%\SandiDesk\reports\SandiDesk-Baseline-Diff-*.{html,json}`; badge drift.
- Pilih baseline acuan, hapus baseline. Command: `list_baselines`, `create_baseline`, `delete_baseline`, `diff_baseline`, `export_baseline_diff`.
- Deteksi drift bisa dipakai oleh Custom Alert Rules (F5).

**Acceptance (terpenuhi):** diff akurat untuk perubahan startup/hosts/port/aplikasi/dll., laporan ekspor ter-escape, kategori gagal tidak memicu false drift.

## F3 — Audit Trail Aktivitas Lokal (P0) — ✅ selesai Fase 2

**Masalah:** aksi penting (blokir firewall, kill proses, hapus startup, tweak registry, clean, uninstall, upgrade winget, ganti power plan) tidak punya jejak.

**Fitur (implementasi):**
- Log append-only JSONL: `%LOCALAPPDATA%\SandiDesk\audit\actions-YYYY-MM.jsonl` — field camelCase `{ts, action, target, paramsSummary, result, elevated, appVersion}`; bulan file mengikuti prefix UTC `ts`.
- Helper Rust `audit_log::record(...)` dipanggil dari wrapper command aksi di `lib.rs` (bukan dari UI saja), mencakup process kill, RAM trim, cleaner, uninstall/trash, winget, hosts/DNS, startup, firewall, privacy, power/thermal, autostart, quick action, kredensial VirusTotal (nilai key tidak dicatat), dan fitur Fase 2.
- Panel **Audit Trail** di halaman "Bukti & Baseline": filter bulan/aksi, pencarian target/parameter/hasil, batas baris, muat ulang, ekspor CSV/JSON ke `%LOCALAPPDATA%\SandiDesk\reports\SandiDesk-Audit-*.{csv,json}` (JSON = array entri).
- Tidak ada command UI untuk mengedit/menghapus log. Command: `get_audit_trail`, `export_audit_trail`.
- Jangan mencatat rahasia (API key, isi file).

**Acceptance (terpenuhi):** aksi privileged tercatat, log hanya bisa dibaca/diekspor dari UI, rotasi per bulan, baris JSONL rusak dihitung dan dilewati saat dibaca.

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
