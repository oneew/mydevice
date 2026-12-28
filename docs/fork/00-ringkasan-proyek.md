# 00 — Ringkasan Proyek

## Identitas

- **Nama produk:** **SandiDesk** — "Meja Kerja Sandiman" (fork pribadi MyDevice)
- **Identifier Tauri:** `io.github.oneew.sandidesk`; package/crate `sandidesk` (`sandidesk_lib`)
- **Basis:** fork pribadi dari [`mosyahi/mydevice`](https://github.com/mosyahi/mydevice) v3.2.0, commit `680ce2fd31c5d67e44d235931753666fb4e7dc5f` (20 Des 2026)
- **Lisensi:** MIT (tetap dipertahankan, atribusi upstream wajib)
- **Lokasi kerja:** `C:\Users\Administrator\mydevice-sandiman`
- **Platform:** Windows 10/11 (x64)
- **Stack:** Rust + Tauri v2 (backend), React 18 + TypeScript + Vite + Tailwind v4 (frontend)
- **Tanggal mulai fork:** 26 Desember 2026

## Visi

> Satu aplikasi desktop Windows untuk **semua kerjaan sandiman / tim keamanan informasi di PC**: monitoring, audit, pembuktian (evidence), hardening, dan dokumentasi — 100% lokal, tanpa telemetry, dengan integrasi AI yang opsional dan terkendali.

Prinsip:

1. **Offline-first & zero telemetry** — data tidak keluar dari PC kecuali aksi eksplisit user.
2. **Reversible & aman** — aksi sistem yang mengubah state harus bisa dibatalkan / punya jejak.
3. **Bukti (evidence) adalah warga kelas satu** — laporan HTML/JSON + hash, tanggal, mesin, pemeriksa.
4. **AI itu opsional** — BYOK / lokal (MCP, Ollama, OpenAI-compatible), default mati, redaksi data sensitif.
5. **Dwibahasa ID/EN** — konsisten di backend dan frontend.
6. **Ikuti disiplin upstream** — `AGENTS.md`: branch per perubahan, Conventional Commits, verifikasi build/test sebelum merge.

## Persona & pilihan produk

- **Opsi yang dipilih: A — Sandiman / tim IT-keamanan.**
- Bukan menyasar orang awam kantor (itu akan jadi opsi B/C kalau nanti diinginkan).
- Implikasi: fitur teknis, detail, audit, bukti, dan kontrol lanjutan boleh tampil; tidak perlu banyak penyederhanaan UI.

## Status saat ini (26 Des 2026)

| Item | Status |
|---|---|
| Audit keamanan upstream | ✅ selesai (statis) |
| Fork lokal + dokumen | ✅ `docs/fork/` + `AI-HANDOFF.md` |
| Dokumen spesifikasi & roadmap | ✅ lengkap di folder ini |
| Skrip instalasi toolchain | ✅ `scripts/setup-toolchain.ps1` |
| Toolchain Rust + MSVC + build/test | ✅ `npm run build` sukses; `cargo test --lib` **73 passed** |
| Rebranding SandiDesk + updater nonaktif | ✅ commit `8455d4f` (ADR D7) |
| Fase 2: Evidence Pack, Baseline & Drift, Audit Trail | ✅ commit `6a095da`; terverifikasi runtime |
| Fase 3+: Hardening, Alert Rules, IOC, MCP/AI | ⬜ berikutnya |

## Daftar dokumen

Lihat [README.md](README.md) untuk indeks lengkap.
