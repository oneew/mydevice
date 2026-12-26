# 01 — Audit Keamanan Upstream (v3.2.0)

- **Tanggal audit:** 26 Desember 2026
- **Objek:** `mosyahi/mydevice` commit `680ce2fd31c5d67e44d235931753666fb4e7dc5f` (clone penuh, riwayat git ikut diperiksa)
- **Metode:** audit statis manual + grep terarah pada seluruh source Rust (`src-tauri/src`, ±750 KB) , frontend TypeScript/React (`src/`), konfigurasi Tauri, workflow CI/CD, dan lockfile. Tidak termasuk dynamic analysis / reverse engineering binary rilis.
- **Kesimpulan:** **tidak ditemukan kode berbahaya** (backdoor, telemetry, exfiltrasi, keylogger, pencurian cookie/kredensial). Layak dijadikan basis fork.

## Rincian temuan

| Area | Temuan | Penilaian |
|---|---|---|
| **Lisensi & visibilitas** | MIT, repo publik, bukan fork | ✅ |
| **Koneksi keluar (backend)** | Hanya `github.com` / `api.github.com` (cek update + statistik repo), `img.shields.io` (statistik), `virustotal.com` (hanya jika user memasukkan API key sendiri), `saweria.co` & `apps.microsoft.com` (link yang dibuka saat diklik user). Semua `reqwest` memakai `https_only(true)`; tidak ada endpoint asing. | ✅ |
| **Frontend** | Tidak ada `fetch`/XHR/WebSocket/`sendBeacon` ke pihak ketiga; hanya `openUrl` ke whitelist di `capabilities/default.json` (github mydevice, virustotal, saweria, apps.microsoft.com). CSP ketat (`script-src 'self'`). | ✅ |
| **Kredensial** | API key VirusTotal disimpan via Windows Credential Manager (`cred_store.rs`, `CredWriteW`/`CredReadW`), validasi printable ASCII maks 512 byte. Tidak ada secret hardcoded. | ✅ |
| **Data browser** | Cleaner hanya menyentuh folder cache (bukan cookies/session/password/bookmark — komentar & kode eksplisit). | ✅ |
| **Eksekusi proses** | PowerShell dijalankan tersembunyi (`-NoProfile -NonInteractive -ExecutionPolicy Bypass -Command`, `CREATE_NO_WINDOW`, UTF-8 via stdin base64). Wajar untuk aplikasi monitoring; input user dikirim lewat stdin (`run_hidden_powershell_with_stdin`), bukan interpolasi string. Binary sistem dipanggil lewat path absolut System32 (`sysbin.rs`) untuk mencegah PATH hijack. Validasi path memblokir UNC, control char, reparse point. | ⚠️ wajar, tetap dicatat |
| **Persistence / autostart** | Hanya `HKCU\...\Run` dengan nama `MyDevice` saat user mengaktifkan Auto-Start (opt-in). Startup deletion hanya item terdaftar dengan allowlist. | ✅ |
| **Privasi / registry tweaks** | Tweak HKCU reversibel untuk privacy (14 item), ditampilkan di UI. Bukan stealth. | ⚠️ by design |
| **Updater** | `tauri-plugin-updater` resmi, verifikasi tanda tangan Ed25519; pubkey valid (`minisign public key F839E49F1730F3C0`); endpoint hanya `github.com/mosyahi/mydevice/releases/latest/download/latest.json`. | ✅ (trust ke akun pemilik repo) |
| **Tauri capabilities** | Least privilege: window `main` vs `widget-minimal` terpisah; `process:allow-restart`, `opener` dibatasi URL whitelist. CIP Gate `ensure_main_window` di 25 command privileged. | ✅ |
| **CI/CD** | Actions di-pin ke commit SHA; ada `cargo audit` + `npm audit`; release dibangun GitHub Actions dengan `TAURI_SIGNING_PRIVATE_KEY` dari secrets. `npm audit --package-lock-only`: 0 vulnerability. | ✅ |
| **Riwayat git** | 45 commit, hanya 1 file pernah dihapus (`SettingsModal.tsx`, refactor wajar). Tidak ada binary aneh di source selain ikon/screenshot. | ✅ |
| **Pola berbahaya** | Tidak ada `Invoke-WebRequest`/`DownloadString`/`FromBase64String` di skrip produksi (hanya di unit test & classifier LOLBin), tidak ada keylogger/clipboard hook, tidak ada akses LSASS/ReadProcessMemory/CreateRemoteThread. | ✅ |

## Catatan kehati-hatian

1. **Repo masih muda** — dibuat 5 Des 2026, ~98 stars, 45 commit. Reputasi belum teruji waktu.
2. **Audit statis bukan jaminan binary** — untuk pemakaian serius, build sendiri dari source dan verifikasi hash.
3. **Fitur yang mengubah sistem** (blokir firewall, kill proses, hapus startup, tweak registry, power plan, cleaner) butuh hak tertentu dan harus dianggap aksi berisiko yang disengaja user.
4. **Trust anchor updater** ada di akun GitHub pemilik repo upstream. Untuk fork pribadi: putuskan nonaktifkan atau ganti endpoint+key sendiri.
5. **PowerShell** masih dipakai untuk sebagian pembacaan/aksi; kandidat migrasi ke native Win32 di fase hardening.

## Rekomendasi untuk fork

- Build dari source sendiri (jangan pakai installer upstream untuk produksi).
- Pertahankan kebiasaan upstream: audit dependency (`cargo audit`, `npm audit`), pin Actions ke SHA, review diff.
- Tambahkan fitur baru dengan prinsip: validasi ketat input user, path absolut, tidak ada eksekusi perintah dari input tanpa sanitasi, tidak ada upload data.
