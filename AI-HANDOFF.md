# AI-HANDOFF — SandiDesk (fork pribadi MyDevice)

> **Baca file ini pertama kali** jika kamu AI / sesi baru yang melanjutkan proyek ini.
> Terakhir diperbarui: 2026-12-26 (sesi 3: Fase 2 — Evidence Pack, Baseline & Drift, Audit Trail selesai).

## 1. Siapa user & tujuannya

- User: orang Indonesia, bekerja sebagai **sandiman** (bidang persandian / keamanan informasi). Bahasa komunikasi: **Indonesia**.
- Kuota/token harian user terbatas → dokumen ini + `docs/fork/*` adalah **sumber kebenaran** agar pekerjaan bisa dilanjutkan sesi berikutnya tanpa mengulang konteks.
- Tujuan: **fork pribadi** dari `mosyahi/mydevice` (MIT) untuk **Windows**, fokus **Opsi A: persona Sandiman / tim IT-keamanan**.
- Visi tambahan: menjadikan aplikasi ini "rumah" untuk semua kerjaan sandiman di PC, plus **integrasi opsional ke AI** (opencode / Claude / ChatGPT / local LLM) — lihat `docs/fork/04-integrasi-ai.md`.

## 2. Keputusan yang sudah dikunci

| Topik | Keputusan |
|---|---|
| Fork / upstream | Fork pribadi, bukan PR ke upstream |
| Platform | Windows saja |
| Persona | Opsi A — sandiman / tim IT-keamanan |
| Nama produk | **SandiDesk** — "Meja Kerja Sandiman" |
| Identifier & kode | Tauri `io.github.oneew.sandidesk`; package/crate `sandidesk`, lib `sandidesk_lib` |
| Updater | **Nonaktif** — pembaruan manual; endpoint upstream kosong, izin `updater:default` dihapus |
| Data fork | `%LOCALAPPDATA%\SandiDesk\` (`audit`, `baselines`, `evidence`, `reports`) |
| Lisensi | Tetap MIT, pertahankan atribusi upstream |
| AI | Opt-in, offline-first, BYOK / MCP lokal, tanpa telemetry, default mati |
| Belum diputuskan | remote `origin` pribadi, ikon pengganti, rilis paket |

Detail ADR: `docs/fork/07-keputusan-desain.md` (D1–D9).

## 3. Lokasi & status repo

- Lokasi: `C:\Users\Administrator\mydevice-sandiman`
- Basis: upstream **v3.2.0**, commit `680ce2fd31c5d67e44d235931753666fb4e7dc5f` (20 Des 2026)
- Branch aktif: `feat/fase2-evidence-baseline-audit`
- Riwayat commit fork:

| Commit | Isi |
|---|---|
| `d1a7b33` | docs(fork): fondasi Sandiman Edition + skrip toolchain |
| `4fbb189` | refactor(ui): gaya native console datar |
| `90f515c`, `4a6a888`, `936e9c7` | docs(fork): catatan refactor UI, toolchain, verifikasi runtime |
| `8455d4f` | chore(brand): rebrand SandiDesk + nonaktifkan updater upstream (25 file) |
| `6a095da` | feat(workbench): Evidence Pack, Baseline & Drift, Audit Trail |
| (setelah `6a095da`) | docs(fork): update roadmap, ADR, arsitektur, spesifikasi, handoff Fase 2 |

- `main` = mirror upstream (belum diubah). **Jangan commit/push langsung ke `main`** (lihat `AGENTS.md`).
- Remote `origin` masih menunjuk `https://github.com/mosyahi/mydevice.git`. **Ganti/hapus** sebelum push ke repo pribadi.

## 4. Sudah dikerjakan

- [x] Audit keamanan upstream → `docs/fork/01-audit-keamanan-upstream.md`
- [x] Peta arsitektur kode → `docs/fork/02-arsitektur-kode.md`
- [x] Spesifikasi fitur Opsi A → `docs/fork/03-spesifikasi-opsiA-sandiman.md`
- [x] Desain integrasi AI → `docs/fork/04-integrasi-ai.md`
- [x] Roadmap → `docs/fork/05-roadmap.md`
- [x] Panduan toolchain + skrip `scripts/setup-toolchain.ps1` → `docs/fork/06-lingkungan-build.md`
- [x] ADR → `docs/fork/07-keputusan-desain.md`
- [x] Toolchain: Rust 1.101.0, VS 2022 Build Tools VCTools, Node 24.15.0, npm 11.21.3; `npm install` 0 vuln
- [x] Refactor UI native console (`4fbb189`): panel datar `rounded-md`, 1 aksen aksi, badge persegi; mode gelap/terang (`html.light-theme`) & dwibahasa ID/EN tetap utuh
- [x] Rebranding SandiDesk (`8455d4f`): nama, identifier, package/crate, window title, ikon & aset tetap upstream, atribusi MIT dipertahankan, updater upstream dinonaktifkan, kredensial VT pindah target ke `SandiDesk:virustotal_api_key`
- [x] **Fase 2 selesai (`6a095da`)**:
  - Backend: modul `paths.rs`, `audit_log.rs`, `baseline.rs`, `evidence.rs`; command Tauri + instrumentasi audit di `lib.rs`.
  - Frontend: halaman `src/pages/EvidencePage.tsx` dengan sub-tab **Evidence Pack**, **Baseline & Drift**, **Audit Trail**; tab sidebar `workbench` ("Bukti & Baseline" / "Evidence & Baseline"); entri Command Palette; opsi default startup page di Settings; tipe & wrapper API.
  - Verifikasi: `npm run build` sukses; `cargo check --all-targets` bersih; `cargo test --lib` **73 passed, 0 failed**; uji runtime nyata via CDP lulus.

## 5. Kontrak Fase 2 (jangan diubah tanpa alasan)

### F1 — Evidence Pack (`src-tauri/src/evidence.rs`)

- Folder: `%LOCALAPPDATA%\SandiDesk\evidence\EP-YYYYMMDD-HHMMSS\` (jika bentrok: `-2`, dst.). Tanpa zip.
- Isi: `report.html`, `data.json`, `manifest.json`, `manifest.sha256`.
  - `manifest.json` mencatat `packId`, `generatedAt`, `tool`, `appVersion`, metadata pemeriksa, opsi redaksi, `redactedFields`, dan daftar file (`path`, `sizeBytes`, `sha256`) untuk `report.html` & `data.json`.
  - `manifest.sha256` berisi `<sha256(manifest.json)>  manifest.json\n`.
- Metadata opsi: `{ caseRef, examiner, organization, notes, redact: { hostname, username, serial, ipMac } }`; 4 toggle redaksi default aktif dan diterapkan **sebelum** file ditulis.
- `report.html` meng-escape semua teks dinamis; berisi ringkasan, hardware, audit keamanan, startup, scheduled tasks, jaringan/koneksi, hosts, aplikasi terpasang, privasi & power plan, baseline tersimpan, audit trail terbaru.
- Command: `generate_evidence_pack(options)` → `EvidencePackResult`; `list_evidence_packs()` → `EvidencePackSummary[]` (hanya folder `EP-*` valid; nama divalidasi `is_safe_file_name`).
- UI: form metadata, redaksi, tombol buat, kartu hasil terakhir (SHA-256 + tombol buka folder/file), daftar paket tersimpan (buka folder / `report.html`).

### F2 — Baseline & Drift (`src-tauri/src/baseline.rs`)

- File: `%LOCALAPPDATA%\SandiDesk\baselines\b-YYYYMMDD-HHMMSS.json`; ID divalidasi ketat (`valid_baseline_id`), daftar mengabaikan file rusak/traversal.
- 9 kategori: `startup`, `scheduledTasks`, `hosts` (hash + isi), `listeningPorts`, `firewallRules` (aturan blokir SandiDesk), `installedApps`, `privacyTweaks`, `powerPlan`, `securityChecks`.
- Kategori yang gagal dikumpulkan masuk `failedCategories` + `warnings` dan **dilewati** (`skipped: true`) — tidak dihitung drift.
- `BaselineSummary.counts`: `{ startup, scheduledTasks, hostsEntries, listeningPorts, firewallRules, installedApps, privacyTweaks, securityChecks }`.
- Diff: acuan `baselineId` vs `targetId` (baseline lain) atau `null` = kondisi live. `BaselineDiffReport` berisi `hasDrift`, `totalAdded/Removed/Changed`, `skippedCategories`, `warnings`, `categories[]` (`added`, `removed`, `changed` dengan `key`, `summary`, `before`, `after`).
- Ekspor HTML/JSON ke `%LOCALAPPDATA%\SandiDesk\reports\SandiDesk-Baseline-Diff-<id>-<stamp>.{html,json}`; HTML ter-escape.
- Command: `list_baselines`, `create_baseline(label?)`, `delete_baseline(id)`, `diff_baseline(id, targetId?)`, `export_baseline_diff(id, targetId?, format)`.
- UI: input label + buat snapshot, daftar baseline (pilih acuan, badge jumlah kategori, hapus dengan konfirmasi), tombol bandingkan, panel laporan drift + pemilih pembanding + ekspor.

### F3 — Audit Trail (`src-tauri/src/audit_log.rs`)

- File: `%LOCALAPPDATA%\SandiDesk\audit\actions-YYYY-MM.jsonl` — append-only; bulan file mengikuti prefix UTC `ts`.
- Field camelCase: `{ ts, action, target, paramsSummary, result, elevated, appVersion }`.
- Helper `audit_log::record(action, target, params_summary, result)` dipanggil dari wrapper command di `lib.rs` (bukan hanya UI), termasuk: process kill/kill_app, ram.trim, history.clear, cleaner.run, app.uninstall, files.trash, winget.upgrade, hosts.clean, dns.apply_preset, startup.delete, credential.vt.save (nilai key = `<redacted>`)/clear, firewall.block/unblock, privacy.tweak/restore_defaults/apply_all, power.plan, thermal.oem_mode, autostart.set, report.health.export, quick_action.run, baseline.create/delete/export_diff, evidence.generate, audit.export.
- `get_audit_trail(month?, search?, action?, limit?)` → `AuditLogReport` (`selectedMonth`, `availableMonths`, `entries`, `totalMatched`, `returned`, `truncated`, `malformedLines`, `actions`, `filePath`); default limit 500, maks 2000; entri terbaru dulu.
- `export_audit_trail(month?, search?, action?, format)` → CSV (UTF-8 BOM, header camelCase) atau JSON **array entri** ke `%LOCALAPPDATA%\SandiDesk\reports\SandiDesk-Audit-<month>-<stamp>.{csv,json}`.
- Tidak ada command untuk edit/hapus log. Baris JSONL rusak dilewati dan dihitung di `malformedLines`.
- UI: filter bulan/aksi, pencarian (Enter/Cari), batas baris, muat ulang, reset filter, ekspor CSV/JSON, tabel entri.

### Frontend Fase 2

- `src/pages/EvidencePage.tsx` — ekspor `EvidencePage`, props `{ language?, initialTab?, onToast }`; `initialTab` default `"evidence"`.
- `src/App.tsx` — lazy `EvidencePage`; state `workbenchSubTab`; `handleNavigate("workbench", subTab)`; render saat `activeTab === "workbench"`.
- `src/types.ts` — `NavTab` & `StartupPageTab` + `"workbench"`; semua tipe workbench.
- `src/api.ts` — wrapper `generateEvidencePack`, `listEvidencePacks`, `listBaselines`, `createBaseline`, `deleteBaseline`, `diffBaseline`, `exportBaselineDiff`, `getAuditTrail`, `exportAuditTrail` (arg camelCase, mis. `targetId`).
- `src/components/Sidebar.tsx` — ikon `FileCheck2`, item `workbench`; `src/utils/i18n.ts` — `navWorkbench`.
- `src/components/CommandPalette.tsx` — `nav_evidence`, `nav_baseline`, `nav_audit`; `src/pages/SettingsPage.tsx` — opsi default startup page `workbench`.
- `src/pages/ToolsPage.tsx` masih menyebut `"mydevice.exe"` di daftar proses dilindungi; kandidat menambah `sandidesk.exe` (jangan hapus yang lama tanpa cek).

## 6. Verifikasi yang sudah lolos (26 Des 2026)

- `npm run build` → sukses (tsc + vite; chunk `EvidencePage` ~42 KB).
- `cd src-tauri; cargo check --all-targets` → sukses, tanpa warning.
- `cargo test --lib` → **73 passed, 0 failed** (unit test baru: `paths`, `audit_log`, `baseline`, `evidence`).
- Runtime `npm run tauri dev` + CDP (skrip sementara di `%LOCALAPPDATA%\Temp\opencode\cdp-test.mjs`, `run-wb-runtime.ps1`):
  - Evidence Pack nyata dibuat: `EP-20261226-145303`, 4 file lengkap, SHA-256 manifest cocok, hash & ukuran file cocok, hostname/username/IP-MAC teredaksi di `data.json` dan `report.html`, catatan `<script>` ter-escape, daftar paket muncul di UI.
  - Baseline nyata dibuat (`b-20261226-145347`, semua 9 kategori, `failedCategories=[]`), diff vs kondisi live `TIDAK ADA DRIFT`, ekspor HTML/JSON valid.
  - Audit Trail UI menampilkan `evidence.generate`, `baseline.create`, `baseline.export_diff`; ekspor CSV/JSON valid; `audit.export` tercatat.
  - Screenshot: `%LOCALAPPDATA%\Temp\opencode\wb-evidence-list.png`, `wb-baseline-diff.png`, `wb-audit.png`.
- Catatan: verifikasi CDP memakai `additionalBrowserArgs: "--remote-debugging-port=9222 ..."` **sementara** di `tauri.conf.json`, lalu sudah **dihapus** sebelum commit. Jangan biarkan arg debug itu ada di konfigurasi permanen.
- Data uji runtime nyata ada di `%LOCALAPPDATA%\SandiDesk\` (evidence, baseline, audit, reports) — bukan bagian repo.

## 7. Langkah berikutnya (urutan)

1. **Fase 3 — Hardening & deteksi (P1)**:
   - **F4 Hardening Checklist**: item otomatis dari `security.rs`, status OK/Rekomendasi/Gagal/Unknown, aksi aman & reversibel, skor, ekspor bagian Evidence Pack.
   - **F5 Custom Alert Rules**: aturan JSON (CPU/RAM/suhu/disk/baterai, proses Temp/Downloads, port listen baru, hosts/startup berubah, drift baseline) + cooldown + aksi toast/audit.
   - **F6 IOC Watchlist Lokal**: impor CSV/JSON tervalidasi (hash/IP/port/filename), pencocokan saat scan proses/koneksi, tanpa download otomatis.
   - **F7 Template laporan & CSV**: print CSS + identitas instansi, ekspor CSV proses/koneksi/startup.
2. **Fase 4 — Integrasi AI**: pisahkan layer data dari Tauri runtime; MCP server stdio `--mcp` read-only (snapshot, proses, koneksi, audit, baseline, audit trail); panduan Settings; opsional panel BYOK/Ollama dengan pratinjau + redaksi + Credential Manager + audit event.
3. **Polish opsional**: hapus `tauri-plugin-updater` yang tidak terpakai, ganti ikon/aset logo, tinjau link GitHub/Saweria/statistik komunitas, tambah `sandidesk.exe` ke daftar proses dilindungi, ganti remote `origin`, paket rilis NSIS/MSI + checksum.

## 8. Aturan penting (jangan dilanggar)

- Ikuti `AGENTS.md` upstream: branch per perubahan, Conventional Commits, merge ke `main` hanya setelah verifikasi.
- **Offline-first, zero telemetry**: jangan tambah koneksi keluar selain yang sudah ada atau yang diminta eksplisit user (BYOK AI / MCP lokal).
- Semua fitur yang mengubah sistem: prefer reversibel, validasi input ketat, path absolut `System32` via `sysbin.rs`, **jangan interpolasi input user ke skrip PowerShell** (pakai `run_hidden_powershell_with_stdin`).
- Jangan commit API key/secret/log personal. API key disimpan di Windows Credential Manager via `cred_store.rs`; audit trail tidak boleh memuat nilai rahasia.
- Perubahan frontend harus lolos `npm run build` (tsc + vite); Rust harus lolos `cargo check --all-targets` dan `cargo test --lib`. Untuk perubahan UI/runtime, uji `npm run tauri dev` dan bersihkan arg debug sebelum commit.
- UI dwibahasa ID/EN: backend `i18n.rs`, frontend `src/utils/i18n.ts` — fitur baru wajib punya string keduanya. Pertahankan mode gelap/terang dan gaya native console.
- Setelah fitur selesai, perbarui dokumen `docs/fork/` + file ini.
- Jangan commit `node_modules/`, `dist/`, `src-tauri/target/`.

## 9. Catatan risiko / utang teknis

- `tauri-plugin-updater` masih terdaftar di builder Rust (`lib.rs`) walau tidak dipakai; endpoint kosong & izin dihapus, jadi tidak ada jaringan updater. Bersihkan saat polish.
- Ikon masih aset upstream; Help/WhatsNew/footer menyebut atribusi fork MyDevice (MIT) dan sebagian link masih ke repo/Saweria upstream.
- `check_github_updates` sekarang stub manual (tanpa jaringan); `get_github_community_stats` masih ada dan bisa menghubungi GitHub/CDN bila dipanggil UI terkait.
- Beberapa fitur lama masih memakai PowerShell (kandidat hardening jangka panjang).
- Beberapa string/identifier internal masih `mydevice`/`MyDevice` dengan sengaja: event `mydevice://...`, localStorage `mydevice_settings_v25`, path data legacy `%LOCALAPPDATA%\MyDevice\`, URL upstream. Jangan rename buta tanpa migrasi.
- `App.tsx` dan beberapa halaman sangat besar (60–125 KB) — pertimbangkan pecah saat menyentuh area itu.
- `CHANGELOG.md` belum diupdate untuk fork; tambahkan catatan rilis fork saat menyiapkan rilis.

## 10. Cara membaca cepat

1. `AI-HANDOFF.md` (file ini)
2. `docs/fork/00-ringkasan-proyek.md`
3. `docs/fork/05-roadmap.md` + `docs/fork/07-keputusan-desain.md`
4. `docs/fork/02-arsitektur-kode.md` saat mulai ngoding
5. `docs/fork/06-lingkungan-build.md` untuk build/test
