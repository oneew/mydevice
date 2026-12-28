# 06 — Lingkungan Build (Windows)

## Status mesin kerja (dicek 26 Des 2026, sebelum instalasi)

| Komponen | Status |
|---|---|
| Windows + PowerShell | ✅ (akun Administrator, bisa elevasi) |
| Git | ✅ 2.52.0 |
| Node.js / npm | ✅ Node v24.15.0 |
| winget | ✅ v1.30.320 |
| WebView2 Runtime | ✅ 159.0.4402.78 |
| Rust (rustc / cargo / rustup) | ✅ terpasang — rustc 1.101.0, cargo 1.101.0 (stable-msvc) |
| MSVC Build Tools (linker C++) | ✅ VS 2022 Build Tools (VCTools) di `C:\Program Files (x86)\Microsoft Visual Studio\2022\BuildTools` |

**Hasil verifikasi 26 Des 2026:** `npm install` ✅ (0 vuln), `npm run build` ✅ (5.9s), `cargo check --all-targets` ✅ (1m 30s), `cargo test --lib` ✅ **56 passed, 0 failed** (1m 16s).

## Instalasi otomatis (disarankan)

Jalankan PowerShell **sebagai Administrator**:

```powershell
cd C:\Users\Administrator\mydevice-sandiman
powershell -ExecutionPolicy Bypass -File .\scripts\setup-toolchain.ps1
```

Skrip akan:
1. Install **Rust (rustup)** via winget (`Rustlang.Rustup`).
2. Install **Visual Studio 2022 Build Tools** dengan workload **VCTools** (MSVC v143 + Windows SDK) via winget.
3. Set toolchain `stable-x86_64-pc-windows-msvc`, tambah komponen `rustfmt` + `clippy`.
4. Verifikasi `rustc`, `cargo`, `node`, `npm`.

Opsi: `-SkipBuildTools` jika hanya ingin Rust; `-VerifyOnly` hanya cek status.

## Instalasi manual (fallback jika winget gagal)

```powershell
winget install --id Rustlang.Rustup -e --accept-package-agreements --accept-source-agreements
winget install --id Microsoft.VisualStudio.2022.BuildTools -e --accept-package-agreements --accept-source-agreements --override "--wait --passive --add Microsoft.VisualStudio.Workload.VCTools --includeRecommended --norestart"

# buka terminal baru, lalu:
rustup default stable-msvc
rustup component add rustfmt clippy
rustc --version; cargo --version
```

Catatan:
- Linker `link.exe` ada di `C:\Program Files (x86)\Microsoft Visual Studio\2022\BuildTools\VC\Tools\MSVC\<versi>\bin\Hostx64\x64`. Rust MSVC toolchain menemukannya otomatis setelah VS Build Tools terpasang (butuh shell baru / restart).
- Jika `cargo` belum dikenali: tambahkan `%USERPROFILE%\.cargo\bin` ke PATH atau buka terminal baru.

## Verifikasi proyek

```powershell
cd C:\Users\Administrator\mydevice-sandiman

# frontend
npm install
npm run build          # tsc && vite build

# backend
cd src-tauri
cargo check --all-targets
cargo test --lib
```

Build pertama akan mengunduh crate Rust dan kompilasi — bisa beberapa menit.

## Menjalankan aplikasi

```powershell
cd C:\Users\Administrator\mydevice-sandiman
npm run tauri dev      # mode dev (Vite + Tauri)
npm run tauri build    # installer NSIS + MSI (LTO, bisa lama)
```

Hasil build: `src-tauri\target\release\bundle\nsis\` dan `...\msi\`.

## Checklist sesuai AGENTS.md sebelum commit

1. `git status` & `git diff` — audit perubahan.
2. `npm run build` sukses.
3. `cd src-tauri; cargo check --all-targets` sukses.
4. `cargo test --lib` sukses.
5. Test runtime di Windows untuk fitur yang diubah.
6. Diff fokus, Conventional Commits, di branch sendiri.

## Catatan fork

- Updater upstream sudah dihapus total (ADR D7 + polish commit `694567f`): `tauri-plugin-updater`/`@tauri-apps/plugin-updater`, `plugins.updater`, `createUpdaterArtifacts`, dan UI Restart-to-Update tidak ada lagi. Tombol "Cek Pembaruan" hanya mengembalikan pesan manual (tanpa jaringan); rilis fork diperbarui manual. Jangan pakai `TAURI_SIGNING_PRIVATE_KEY` upstream. Bila nanti ingin auto-update, buat endpoint + keypair minisign milik fork sendiri.
- Identifier app sudah diganti ke `io.github.oneew.sandidesk` (package `sandidesk`) agar tidak bentrok dengan upstream `com.mosyahi.mydevice`.
- Skrip `scripts/setup-toolchain.ps1` idempoten (aman dijalankan ulang).
