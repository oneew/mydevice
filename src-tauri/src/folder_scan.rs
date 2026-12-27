//! R8 - Scan Folder (Snapshot + Diff).
//!
//! User memilih folder secara manual, aplikasi menghitung SHA-256 file di dalamnya
//! (rekursif, tanpa mengikuti symlink), lalu menyimpan snapshot ke
//! `%LOCALAPPDATA%\SandiDesk\folders\snapshots.json`.
//!
//! "Bandingkan Sekarang" memindai ulang folder secara langsung (tidak mengubah snapshot)
//! lalu menampilkan file yang ditambah, diubah, dan dihapus. Hasil snapshot **tidak**
//! dicampur ke Watchlist IOC agar label "Watchlist match" tetap akurat.

use crate::paths;
use serde::{Deserialize, Serialize};
use std::collections::BTreeMap;
use std::fs;
use std::path::{Path, PathBuf};
use std::time::{Instant, UNIX_EPOCH};

pub const FOLDER_SCHEMA: u32 = 1;
pub const MAX_FOLDER_FILES: usize = 5000;
pub const MAX_FOLDER_FILE_BYTES: u64 = 64 * 1024 * 1024;
pub const MAX_FOLDER_DEPTH: usize = 12;
pub const MAX_SNAPSHOTS: usize = 50;

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct FolderFileEntry {
    pub rel_path: String,
    pub size: u64,
    pub modified: u64,
    /// Kosong bila file terlalu besar / tidak bisa dibaca.
    #[serde(default)]
    pub sha256: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct FolderSnapshot {
    pub id: String,
    pub path: String,
    pub label: String,
    pub scanned_at: String,
    pub file_count: usize,
    pub total_bytes: u64,
    pub hashed: usize,
    pub skipped_large: usize,
    pub skipped_unreadable: usize,
    pub truncated: bool,
    pub duration_ms: u64,
    #[serde(default)]
    pub files: Vec<FolderFileEntry>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct FolderSnapshotSummary {
    pub id: String,
    pub path: String,
    pub label: String,
    pub scanned_at: String,
    pub file_count: usize,
    pub total_bytes: u64,
    pub hashed: usize,
    pub skipped_large: usize,
    pub skipped_unreadable: usize,
    pub truncated: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct FolderChange {
    pub rel_path: String,
    pub before_sha256: String,
    pub after_sha256: String,
    pub size_before: u64,
    pub size_after: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct FolderDiffReport {
    pub snapshot_id: String,
    pub path: String,
    pub label: String,
    pub compared_at: String,
    pub files_scanned: usize,
    pub added: Vec<FolderChange>,
    pub modified: Vec<FolderChange>,
    pub removed: Vec<FolderChange>,
    pub unchanged: usize,
    pub warnings: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase", default)]
struct FolderStore {
    schema: u32,
    updated_at: String,
    snapshots: Vec<FolderSnapshot>,
}

fn tr<'a>(en: bool, id: &'a str, eng: &'a str) -> &'a str {
    if en { eng } else { id }
}

fn store_path() -> PathBuf {
    paths::subdir("folders").join("snapshots.json")
}

fn empty_store() -> FolderStore {
    FolderStore {
        schema: FOLDER_SCHEMA,
        updated_at: String::new(),
        snapshots: Vec::new(),
    }
}

fn load_store() -> FolderStore {
    match fs::read_to_string(store_path()) {
        Ok(raw) => {
            let mut s = serde_json::from_str::<FolderStore>(&raw).unwrap_or_else(|_| empty_store());
            s.schema = FOLDER_SCHEMA;
            for snap in s.snapshots.iter_mut() {
                snap.files.truncate(MAX_FOLDER_FILES);
            }
            s.snapshots.truncate(MAX_SNAPSHOTS);
            s
        }
        Err(_) => empty_store(),
    }
}

fn save_store(store: &FolderStore) -> Result<(), String> {
    let dir = paths::subdir("folders");
    fs::create_dir_all(&dir)
        .map_err(|e| crate::i18n::err("Gagal membuat folder data snapshot", "Failed to create snapshot folder", e))?;
    let tmp = dir.join("snapshots.json.tmp");
    let body = serde_json::to_string_pretty(store)
        .map_err(|e| crate::i18n::err("Gagal menyusun snapshot", "Failed to serialize snapshot", e))?;
    fs::write(&tmp, body)
        .map_err(|e| crate::i18n::err("Gagal menulis snapshot", "Failed to write snapshot", e))?;
    fs::rename(&tmp, store_path())
        .map_err(|e| crate::i18n::err("Gagal menyimpan snapshot", "Failed to save snapshot", e))
}

fn display_path(p: &Path) -> String {
    let s = p.to_string_lossy();
    s.strip_prefix(r"\\?\").unwrap_or(&s).to_string()
}

fn summary_of(s: &FolderSnapshot) -> FolderSnapshotSummary {
    FolderSnapshotSummary {
        id: s.id.clone(),
        path: s.path.clone(),
        label: s.label.clone(),
        scanned_at: s.scanned_at.clone(),
        file_count: s.file_count,
        total_bytes: s.total_bytes,
        hashed: s.hashed,
        skipped_large: s.skipped_large,
        skipped_unreadable: s.skipped_unreadable,
        truncated: s.truncated,
    }
}

fn build_snapshot(root: &Path, id: &str, label: &str) -> Result<FolderSnapshot, String> {
    let en = crate::i18n::is_en();
    if !root.exists() || !root.is_dir() {
        return Err(tr(en, "Folder tidak ditemukan atau bukan direktori", "Folder not found or not a directory").to_string());
    }
    let canonical = fs::canonicalize(root)
        .map_err(|e| crate::i18n::err("Gagal membuka folder", "Failed to open folder", e))?;
    if !canonical.is_dir() {
        return Err(tr(en, "Path bukan direktori", "Path is not a directory").to_string());
    }
    let started = Instant::now();
    let mut files: Vec<FolderFileEntry> = Vec::new();
    let mut total_bytes = 0u64;
    let mut hashed = 0usize;
    let mut skipped_large = 0usize;
    let mut skipped_unreadable = 0usize;
    let mut truncated = false;

    let walker = walkdir::WalkDir::new(&canonical)
        .follow_links(false)
        .max_depth(MAX_FOLDER_DEPTH)
        .into_iter()
        .filter_entry(|e| e.depth() == 0 || !e.file_type().is_symlink());

    for entry in walker.flatten() {
        if !entry.file_type().is_file() {
            continue;
        }
        if files.len() >= MAX_FOLDER_FILES {
            truncated = true;
            break;
        }
        let Ok(rel) = entry.path().strip_prefix(&canonical) else {
            continue;
        };
        let rel_path = rel
            .components()
            .map(|c| c.as_os_str().to_string_lossy().into_owned())
            .collect::<Vec<_>>()
            .join("/");
        let Ok(meta) = fs::metadata(entry.path()) else {
            skipped_unreadable += 1;
            continue;
        };
        let size = meta.len();
        let modified = meta
            .modified()
            .ok()
            .and_then(|t| t.duration_since(UNIX_EPOCH).ok())
            .map(|d| d.as_secs())
            .unwrap_or(0);
        let sha256 = if size > MAX_FOLDER_FILE_BYTES {
            skipped_large += 1;
            String::new()
        } else {
            match crate::ioc::sha256_file(entry.path()) {
                Some(h) => {
                    hashed += 1;
                    h
                }
                None => {
                    skipped_unreadable += 1;
                    String::new()
                }
            }
        };
        total_bytes = total_bytes.saturating_add(size);
        files.push(FolderFileEntry {
            rel_path,
            size,
            modified,
            sha256,
        });
    }

    files.sort_by(|a, b| a.rel_path.to_lowercase().cmp(&b.rel_path.to_lowercase()).then(a.rel_path.cmp(&b.rel_path)));

    Ok(FolderSnapshot {
        id: id.to_string(),
        path: display_path(&canonical),
        label: label.to_string(),
        scanned_at: paths::utc_now_rfc3339(),
        file_count: files.len(),
        total_bytes,
        hashed,
        skipped_large,
        skipped_unreadable,
        truncated,
        duration_ms: started.elapsed().as_millis() as u64,
        files,
    })
}

fn snapshot_label(root: &Path) -> String {
    let name = root
        .file_name()
        .map(|n| n.to_string_lossy().into_owned())
        .unwrap_or_default();
    if name.trim().is_empty() {
        paths::one_line(&display_path(root), 80)
    } else {
        paths::one_line(&name, 80)
    }
}

fn compute_diff(
    old: &FolderSnapshot,
    cur: &FolderSnapshot,
) -> (Vec<FolderChange>, Vec<FolderChange>, Vec<FolderChange>, usize) {
    let before: BTreeMap<&str, &FolderFileEntry> = old.files.iter().map(|f| (f.rel_path.as_str(), f)).collect();
    let after: BTreeMap<&str, &FolderFileEntry> = cur.files.iter().map(|f| (f.rel_path.as_str(), f)).collect();

    let mut added = Vec::new();
    let mut modified = Vec::new();
    let mut removed = Vec::new();
    let mut unchanged = 0usize;

    for (rel, a) in &after {
        match before.get(rel) {
            None => added.push(FolderChange {
                rel_path: (*rel).to_string(),
                before_sha256: String::new(),
                after_sha256: a.sha256.clone(),
                size_before: 0,
                size_after: a.size,
            }),
            Some(b) => {
                let same = if !a.sha256.is_empty() && !b.sha256.is_empty() {
                    a.sha256 == b.sha256
                } else {
                    a.size == b.size && a.modified == b.modified
                };
                if same {
                    unchanged += 1;
                } else {
                    modified.push(FolderChange {
                        rel_path: (*rel).to_string(),
                        before_sha256: b.sha256.clone(),
                        after_sha256: a.sha256.clone(),
                        size_before: b.size,
                        size_after: a.size,
                    });
                }
            }
        }
    }
    for (rel, b) in &before {
        if !after.contains_key(rel) {
            removed.push(FolderChange {
                rel_path: (*rel).to_string(),
                before_sha256: b.sha256.clone(),
                after_sha256: String::new(),
                size_before: b.size,
                size_after: 0,
            });
        }
    }
    added.sort_by(|a, b| a.rel_path.cmp(&b.rel_path));
    modified.sort_by(|a, b| a.rel_path.cmp(&b.rel_path));
    removed.sort_by(|a, b| a.rel_path.cmp(&b.rel_path));
    (added, modified, removed, unchanged)
}

pub fn list_snapshots() -> Vec<FolderSnapshotSummary> {
    let mut out: Vec<FolderSnapshotSummary> = load_store().snapshots.iter().map(summary_of).collect();
    out.sort_by(|a, b| b.scanned_at.cmp(&a.scanned_at).then_with(|| a.path.cmp(&b.path)));
    out
}

/// Pindai folder dan simpan/perbarui snapshot untuk folder tersebut.
pub fn scan_folder(path: &str) -> Result<FolderSnapshot, String> {
    let en = crate::i18n::is_en();
    let raw = path.trim().trim_matches('"');
    if raw.is_empty() {
        return Err(tr(en, "Path folder kosong", "Folder path is empty").to_string());
    }
    let root = Path::new(raw);
    if !root.exists() || !root.is_dir() {
        return Err(tr(en, "Folder tidak ditemukan atau bukan direktori", "Folder not found or not a directory").to_string());
    }
    let canonical = fs::canonicalize(root)
        .map_err(|e| crate::i18n::err("Gagal membuka folder", "Failed to open folder", e))?;
    let display = display_path(&canonical);
    let label = snapshot_label(&canonical);

    let mut store = load_store();
    let existing_idx = store
        .snapshots
        .iter()
        .position(|s| s.path.eq_ignore_ascii_case(&display));
    let id = match existing_idx {
        Some(i) => store.snapshots[i].id.clone(),
        None => format!("f-{}", chrono::Local::now().format("%Y%m%d-%H%M%S%3f")),
    };

    let snapshot = build_snapshot(&canonical, &id, &label)?;
    match existing_idx {
        Some(i) => store.snapshots[i] = snapshot.clone(),
        None => store.snapshots.push(snapshot.clone()),
    }
    if store.snapshots.len() > MAX_SNAPSHOTS {
        store.snapshots.sort_by(|a, b| b.scanned_at.cmp(&a.scanned_at));
        store.snapshots.truncate(MAX_SNAPSHOTS);
    }
    store.schema = FOLDER_SCHEMA;
    store.updated_at = paths::utc_now_rfc3339();
    save_store(&store)?;
    Ok(snapshot)
}

/// Pindai ulang folder snapshot dan bandingkan dengan snapshot tersimpan (tidak mengubah snapshot).
pub fn diff_snapshot(id: &str) -> Result<FolderDiffReport, String> {
    let en = crate::i18n::is_en();
    let store = load_store();
    let old = store
        .snapshots
        .iter()
        .find(|s| s.id == id)
        .cloned()
        .ok_or_else(|| tr(en, "Snapshot tidak ditemukan", "Snapshot not found").to_string())?;
    let root = Path::new(&old.path);
    if !root.exists() || !root.is_dir() {
        return Err(tr(en, "Folder snapshot sudah tidak ada atau tidak dapat diakses", "Snapshot folder no longer exists or is inaccessible").to_string());
    }
    let cur = build_snapshot(root, &old.id, &old.label)?;
    let (added, modified, removed, unchanged) = compute_diff(&old, &cur);
    let mut warnings: Vec<String> = Vec::new();
    if cur.truncated {
        warnings.push(if en {
            format!("Scan was capped at {} files; comparison may be incomplete.", MAX_FOLDER_FILES)
        } else {
            format!("Pemindaian dibatasi {} file; hasil perbandingan mungkin tidak lengkap.", MAX_FOLDER_FILES)
        });
    }
    if cur.skipped_large > 0 {
        warnings.push(if en {
            format!("{} files larger than 64 MB skipped hashing.", cur.skipped_large)
        } else {
            format!("{} file lebih dari 64 MB dilewati hashing-nya.", cur.skipped_large)
        });
    }
    if cur.skipped_unreadable > 0 {
        warnings.push(if en {
            format!("{} files could not be read.", cur.skipped_unreadable)
        } else {
            format!("{} file tidak dapat dibaca.", cur.skipped_unreadable)
        });
    }
    Ok(FolderDiffReport {
        snapshot_id: old.id,
        path: old.path,
        label: old.label,
        compared_at: paths::utc_now_rfc3339(),
        files_scanned: cur.file_count,
        added,
        modified,
        removed,
        unchanged,
        warnings,
    })
}

pub fn delete_snapshot(id: &str) -> Result<(), String> {
    let en = crate::i18n::is_en();
    let mut store = load_store();
    let before = store.snapshots.len();
    store.snapshots.retain(|s| s.id != id);
    if store.snapshots.len() == before {
        return Err(tr(en, "Snapshot tidak ditemukan", "Snapshot not found").to_string());
    }
    store.updated_at = paths::utc_now_rfc3339();
    save_store(&store)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn temp_dir(tag: &str) -> PathBuf {
        let dir = std::env::temp_dir().join(format!(
            "sandidesk-folder-test-{}-{}-{}",
            tag,
            std::process::id(),
            chrono::Local::now().format("%H%M%S%3f")
        ));
        let _ = fs::remove_dir_all(&dir);
        fs::create_dir_all(&dir).unwrap();
        dir
    }

    #[test]
    fn scan_then_diff_detects_changes() {
        let root = temp_dir("diff");
        fs::write(root.join("a.txt"), b"hello").unwrap();
        fs::create_dir_all(root.join("sub")).unwrap();
        fs::write(root.join("sub/b.txt"), b"world").unwrap();
        fs::write(root.join("gone.txt"), b"bye").unwrap();

        let old = build_snapshot(&root, "t-1", "test").unwrap();
        assert_eq!(old.file_count, 3);
        assert_eq!(old.hashed, 3);
        assert!(old.files.iter().all(|f| f.sha256.len() == 64));

        fs::write(root.join("a.txt"), b"hello changed").unwrap();
        fs::remove_file(root.join("gone.txt")).unwrap();
        fs::write(root.join("new.txt"), b"new").unwrap();

        let cur = build_snapshot(&root, "t-1", "test").unwrap();
        let (added, modified, removed, unchanged) = compute_diff(&old, &cur);
        assert_eq!(added.len(), 1);
        assert_eq!(added[0].rel_path, "new.txt");
        assert_eq!(modified.len(), 1);
        assert_eq!(modified[0].rel_path, "a.txt");
        assert_ne!(modified[0].before_sha256, modified[0].after_sha256);
        assert_eq!(removed.len(), 1);
        assert_eq!(removed[0].rel_path, "gone.txt");
        assert_eq!(unchanged, 1);

        let _ = fs::remove_dir_all(&root);
    }

    #[test]
    fn rejects_missing_or_non_directory_paths() {
        assert!(scan_folder("").is_err());
        let root = temp_dir("err");
        let file = root.join("file.txt");
        fs::write(&file, b"x").unwrap();
        assert!(scan_folder(&file.to_string_lossy()).is_err());
        let _ = fs::remove_dir_all(&root);
    }

    #[test]
    fn identical_folders_have_no_diff() {
        let root = temp_dir("same");
        fs::write(root.join("one.txt"), b"one").unwrap();
        let a = build_snapshot(&root, "t-2", "same").unwrap();
        let b = build_snapshot(&root, "t-2", "same").unwrap();
        let (added, modified, removed, unchanged) = compute_diff(&a, &b);
        assert!(added.is_empty() && modified.is_empty() && removed.is_empty());
        assert_eq!(unchanged, 1);
        let _ = fs::remove_dir_all(&root);
    }
}
