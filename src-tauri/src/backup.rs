//! R9 - Backup & Restore data SandiDesk.
//!
//! Mengekspor data konfigurasi & pengetahuan lokal ke satu file JSON di
//! `%LOCALAPPDATA%\SandiDesk\backups\sandidesk-backup-YYYYMMDD-HHMMSS.json`, dan
//! memulihkannya kembali. Yang dicakup: audit trail, baseline, template laporan,
//! aturan & riwayat alert, watchlist IOC, hardening (referensi + backup registry),
//! dan snapshot folder. Tidak mencakup paket bukti/laporan hasil generate dan
//! tidak pernah menyertakan API key (tersimpan di Windows Credential Manager).
//!
//! Sebelum restore, kondisi saat ini otomatis dibackup dulu ke `pre-restore-*.json`.
//! File audit yang sudah ada tidak ditimpa (audit trail bersifat append-only).

use crate::paths;
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::fs;
use std::path::{Path, PathBuf};

pub const BACKUP_SCHEMA: u32 = 1;
pub const BACKUP_ROOTS: &[&str] = &[
    "audit",
    "baselines",
    "templates",
    "alerts",
    "ioc",
    "hardening",
    "folders",
];
const ALLOWED_EXTS: &[&str] = &["json", "jsonl", "txt", "md"];
const MAX_BACKUP_FILES: usize = 200;
const MAX_FILE_BYTES: u64 = 5 * 1024 * 1024;
const MAX_TOTAL_BYTES: u64 = 25 * 1024 * 1024;
const MAX_BUNDLE_FILE_BYTES: u64 = 32 * 1024 * 1024;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BackupFile {
    pub path: String,
    pub size: u64,
    pub content: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BackupBundle {
    pub schema: u32,
    pub created_at: String,
    pub app_version: String,
    #[serde(default)]
    pub files: Vec<BackupFile>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BackupExportResult {
    pub path: String,
    pub file_count: usize,
    pub total_bytes: u64,
    pub created_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BackupRestoreResult {
    pub restored: usize,
    pub skipped: usize,
    pub warnings: Vec<String>,
    pub safety_backup_path: Option<String>,
}

fn tr<'a>(en: bool, id: &'a str, eng: &'a str) -> &'a str {
    if en { eng } else { id }
}

fn allowed_ext(name: &str) -> bool {
    match name.rsplit_once('.') {
        Some((_, ext)) => ALLOWED_EXTS.contains(&ext.to_ascii_lowercase().as_str()),
        None => false,
    }
}

/// Validasi path relatif di dalam bundle: hanya `<root yang diizinkan>/...` dengan
/// ekstensi yang diizinkan, tanpa `..`, path absolut, atau backslash.
pub fn is_valid_backup_rel_path(rel: &str) -> bool {
    if rel.is_empty() || rel.len() > 240 || rel.contains('\\') || rel.contains(':') {
        return false;
    }
    if rel.starts_with('/') || rel.ends_with('/') {
        return false;
    }
    let parts: Vec<&str> = rel.split('/').collect();
    if parts.len() < 2 || parts.len() > 4 {
        return false;
    }
    if !BACKUP_ROOTS.contains(&parts[0]) {
        return false;
    }
    if parts
        .iter()
        .any(|p| p.is_empty() || *p == "." || *p == ".." || p.ends_with('.') || p.ends_with(' '))
    {
        return false;
    }
    let file_name = parts[parts.len() - 1];
    if file_name.is_empty() || !allowed_ext(file_name) {
        return false;
    }
    true
}

fn rel_with_slashes(root: &Path, path: &Path) -> Option<String> {
    let rel = path.strip_prefix(root).ok()?;
    let parts: Vec<String> = rel
        .components()
        .map(|c| c.as_os_str().to_string_lossy().into_owned())
        .collect();
    if parts.is_empty() {
        None
    } else {
        Some(parts.join("/"))
    }
}

fn collect_files(root: &Path) -> (Vec<BackupFile>, Vec<String>) {
    let en = crate::i18n::is_en();
    let mut files: Vec<BackupFile> = Vec::new();
    let mut warnings: Vec<String> = Vec::new();
    let mut total: u64 = 0;
    let mut hit_total_cap = false;

    'outer: for top in BACKUP_ROOTS {
        let dir = root.join(top);
        if !dir.is_dir() {
            continue;
        }
        for entry in walkdir::WalkDir::new(&dir)
            .max_depth(4)
            .follow_links(false)
            .into_iter()
            .flatten()
        {
            if !entry.file_type().is_file() {
                continue;
            }
            let Some(rel) = rel_with_slashes(root, entry.path()) else {
                continue;
            };
            if !is_valid_backup_rel_path(&rel) {
                continue;
            }
            if files.len() >= MAX_BACKUP_FILES {
                warnings.push(if en {
                    format!("File cap of {} reached; remaining files skipped.", MAX_BACKUP_FILES)
                } else {
                    format!("Batas {} file tercapai; sisa file dilewati.", MAX_BACKUP_FILES)
                });
                break 'outer;
            }
            let Ok(meta) = fs::metadata(entry.path()) else {
                continue;
            };
            if meta.len() > MAX_FILE_BYTES {
                warnings.push(if en {
                    format!("{} skipped (larger than 5 MB).", rel)
                } else {
                    format!("{} dilewati (lebih dari 5 MB).", rel)
                });
                continue;
            }
            if total.saturating_add(meta.len()) > MAX_TOTAL_BYTES {
                hit_total_cap = true;
                break 'outer;
            }
            let Ok(content) = fs::read_to_string(entry.path()) else {
                warnings.push(if en {
                    format!("{} skipped (not UTF-8 text).", rel)
                } else {
                    format!("{} dilewati (bukan teks UTF-8).", rel)
                });
                continue;
            };
            total = total.saturating_add(content.len() as u64);
            files.push(BackupFile {
                path: rel,
                size: content.len() as u64,
                content,
            });
        }
    }
    if hit_total_cap {
        warnings.push(
            tr(
                en,
                "Batas total 25 MB tercapai; sebagian file tidak disertakan.",
                "Total cap of 25 MB reached; some files were not included.",
            )
            .to_string(),
        );
    }
    files.sort_by(|a, b| a.path.cmp(&b.path));
    (files, warnings)
}

fn export_to(root: &Path, dest_dir: &Path, stem: &str) -> Result<(BackupExportResult, Vec<String>), String> {
    let en = crate::i18n::is_en();
    let (files, warnings) = collect_files(root);
    let created_at = paths::utc_now_rfc3339();
    let bundle = BackupBundle {
        schema: BACKUP_SCHEMA,
        created_at: created_at.clone(),
        app_version: env!("CARGO_PKG_VERSION").to_string(),
        files,
    };
    fs::create_dir_all(dest_dir)
        .map_err(|e| crate::i18n::err("Gagal membuat folder backup", "Failed to create backup folder", e))?;
    let path = paths::unique_file_path(dest_dir, stem, "json");
    let total_bytes: u64 = bundle.files.iter().map(|f| f.size).sum();
    let file_count = bundle.files.len();
    let body = serde_json::to_string_pretty(&bundle)
        .map_err(|e| crate::i18n::err("Gagal menyusun backup", "Failed to serialize backup", e))?;
    fs::write(&path, body)
        .map_err(|e| crate::i18n::err("Gagal menulis file backup", "Failed to write backup file", e))?;
    let _ = en;
    Ok((
        BackupExportResult {
            path: display_path(&path),
            file_count,
            total_bytes,
            created_at,
        },
        warnings,
    ))
}

fn display_path(p: &Path) -> String {
    let s = p.to_string_lossy();
    s.strip_prefix(r"\\?\").unwrap_or(&s).to_string()
}

fn validate_bundle(bundle: &BackupBundle) -> Result<(), String> {
    let en = crate::i18n::is_en();
    if bundle.schema != BACKUP_SCHEMA {
        return Err(tr(en, "Versi backup tidak didukung", "Unsupported backup version").to_string());
    }
    if bundle.files.is_empty() {
        return Err(tr(en, "Backup tidak berisi data SandiDesk yang dikenali", "Backup contains no recognizable SandiDesk data").to_string());
    }
    if bundle.files.len() > MAX_BACKUP_FILES {
        return Err(tr(en, "Backup berisi terlalu banyak file", "Backup contains too many files").to_string());
    }
    let mut total: u64 = 0;
    for f in &bundle.files {
        if !is_valid_backup_rel_path(&f.path) {
            return Err(format!(
                "{}: {}",
                tr(en, "Path backup tidak valid", "Invalid backup path"),
                f.path
            ));
        }
        let size = f.content.len() as u64;
        if size > MAX_FILE_BYTES {
            return Err(format!(
                "{}: {} (5 MB)",
                tr(en, "File backup terlalu besar", "Backup file too large"),
                f.path
            ));
        }
        total = total.saturating_add(size);
        if total > MAX_TOTAL_BYTES {
            return Err(tr(en, "Total ukuran backup melebihi 25 MB", "Backup total size exceeds 25 MB").to_string());
        }
    }
    Ok(())
}

fn restore_into(root: &Path, bundle: &BackupBundle) -> Result<BackupRestoreResult, String> {
    let en = crate::i18n::is_en();
    validate_bundle(bundle)?;
    let mut restored = 0usize;
    let mut skipped = 0usize;
    let mut warnings: Vec<String> = Vec::new();

    for f in &bundle.files {
        let parts: Vec<&str> = f.path.split('/').collect();
        let dest = root.join(parts[0]).join(parts[1..].iter().collect::<PathBuf>());
        if parts[0] == "audit" && dest.exists() {
            skipped += 1;
            warnings.push(if en {
                format!("{} skipped: existing audit file is not overwritten.", f.path)
            } else {
                format!("{} dilewati: file audit yang ada tidak ditimpa.", f.path)
            });
            continue;
        }
        if let Some(parent) = dest.parent() {
            fs::create_dir_all(parent).map_err(|e| {
                crate::i18n::err("Gagal membuat folder tujuan restore", "Failed to create restore target folder", e)
            })?;
        }
        let digest = hex::encode(Sha256::digest(f.content.as_bytes()));
        fs::write(&dest, f.content.as_bytes()).map_err(|e| {
            let msg = if en {
                format!("Failed to write {} (sha256 {})", f.path, &digest[..12])
            } else {
                format!("Gagal menulis {} (sha256 {})", f.path, &digest[..12])
            };
            crate::i18n::err(&msg, &msg, e)
        })?;
        restored += 1;
    }

    Ok(BackupRestoreResult {
        restored,
        skipped,
        warnings,
        safety_backup_path: None,
    })
}

/// Buat backup data aplikasi ke folder `%LOCALAPPDATA%\SandiDesk\backups`.
pub fn export_backup() -> Result<(BackupExportResult, Vec<String>), String> {
    let root = paths::app_data_dir();
    let dest = paths::subdir("backups");
    let stem = format!("sandidesk-backup-{}", paths::local_stamp());
    export_to(&root, &dest, &stem)
}

/// Pulihkan data aplikasi dari file backup JSON. Backup pengaman dibuat otomatis dulu.
pub fn restore_backup(path: &str) -> Result<BackupRestoreResult, String> {
    let en = crate::i18n::is_en();
    let raw_path = path.trim().trim_matches('"');
    if raw_path.is_empty() {
        return Err(tr(en, "Path backup kosong", "Backup path is empty").to_string());
    }
    let file = Path::new(raw_path);
    let meta = fs::metadata(file)
        .map_err(|e| crate::i18n::err("File backup tidak dapat dibaca", "Backup file cannot be read", e))?;
    if !meta.is_file() {
        return Err(tr(en, "Path backup bukan file", "Backup path is not a file").to_string());
    }
    if meta.len() > MAX_BUNDLE_FILE_BYTES {
        return Err(tr(en, "File backup terlalu besar (maks 32 MB)", "Backup file is too large (max 32 MB)").to_string());
    }
    let raw = fs::read_to_string(file)
        .map_err(|e| crate::i18n::err("Gagal membaca file backup", "Failed to read backup file", e))?;
    let bundle: BackupBundle = serde_json::from_str(&raw)
        .map_err(|e| crate::i18n::err("File backup tidak valid", "Invalid backup file", e))?;
    validate_bundle(&bundle)?;

    let root = paths::app_data_dir();
    let dest = paths::subdir("backups");
    let stem = format!("pre-restore-{}", paths::local_stamp());
    let safety = export_to(&root, &dest, &stem).map(|(r, _)| r.path).ok();

    let mut result = restore_into(&root, &bundle)?;
    result.safety_backup_path = safety;
    Ok(result)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn temp_dir(tag: &str) -> PathBuf {
        let dir = std::env::temp_dir().join(format!(
            "sandidesk-backup-test-{}-{}-{}",
            tag,
            std::process::id(),
            chrono::Local::now().format("%H%M%S%3f")
        ));
        let _ = fs::remove_dir_all(&dir);
        fs::create_dir_all(&dir).unwrap();
        dir
    }

    #[test]
    fn validates_relative_paths() {
        assert!(is_valid_backup_rel_path("templates/report.json"));
        assert!(is_valid_backup_rel_path("audit/actions-2026-12.jsonl"));
        assert!(!is_valid_backup_rel_path("../secret.json"));
        assert!(!is_valid_backup_rel_path("templates/../../evil.json"));
        assert!(!is_valid_backup_rel_path("reports/x.json"));
        assert!(!is_valid_backup_rel_path("templates/a.exe"));
        assert!(!is_valid_backup_rel_path("C:/x/templates/a.json"));
        assert!(!is_valid_backup_rel_path("templates\\report.json"));
        assert!(!is_valid_backup_rel_path("templates/"));
    }

    #[test]
    fn export_and_restore_roundtrip_skips_existing_audit() {
        let src = temp_dir("src");
        let dst = temp_dir("dst");
        fs::create_dir_all(src.join("templates")).unwrap();
        fs::create_dir_all(src.join("audit")).unwrap();
        fs::create_dir_all(src.join("reports")).unwrap();
        fs::write(src.join("templates/report.json"), b"{\"organization\":\"Test\"}").unwrap();
        fs::write(src.join("audit/actions-2026-12.jsonl"), b"{\"action\":\"a\"}\n").unwrap();
        fs::write(src.join("reports/should-not-include.json"), b"{}").unwrap();

        let dest = temp_dir("out");
        let (res, _warn) = export_to(&src, &dest, "sandidesk-backup-test").unwrap();
        assert_eq!(res.file_count, 2);
        let raw = fs::read_to_string(&res.path).unwrap();
        let bundle: BackupBundle = serde_json::from_str(&raw).unwrap();
        assert!(bundle.files.iter().all(|f| !f.path.starts_with("reports/")));

        // Existing audit file in destination must not be overwritten.
        fs::create_dir_all(dst.join("audit")).unwrap();
        fs::write(dst.join("audit/actions-2026-12.jsonl"), b"{\"action\":\"new\"}\n").unwrap();
        let out = restore_into(&dst, &bundle).unwrap();
        assert_eq!(out.restored, 1);
        assert_eq!(out.skipped, 1);
        assert_eq!(
            fs::read_to_string(dst.join("audit/actions-2026-12.jsonl")).unwrap(),
            "{\"action\":\"new\"}\n"
        );
        assert_eq!(
            fs::read_to_string(dst.join("templates/report.json")).unwrap(),
            "{\"organization\":\"Test\"}"
        );

        for d in [src, dst, dest] {
            let _ = fs::remove_dir_all(d);
        }
    }

    #[test]
    fn rejects_invalid_bundles() {
        let bad = BackupBundle {
            schema: 1,
            created_at: String::new(),
            app_version: String::new(),
            files: vec![BackupFile {
                path: "templates/../../evil.json".into(),
                size: 2,
                content: "{}".into(),
            }],
        };
        assert!(validate_bundle(&bad).is_err());

        let empty = BackupBundle {
            schema: 1,
            created_at: String::new(),
            app_version: String::new(),
            files: vec![],
        };
        assert!(validate_bundle(&empty).is_err());
    }
}
