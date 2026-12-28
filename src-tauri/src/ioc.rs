//! F6 - IOC Watchlist Lokal.
//!
//! Impor manual daftar indikator (CSV/JSON) ke `%LOCALAPPDATA%\SandiDesk\ioc\watchlist.json`:
//! `sha256`, `filename`, `port`, `remote_ip`, `note`. Dipakai untuk mencocokkan proses yang
//! berjalan (nama file + hash SHA-256 exe), koneksi jaringan (IP remote / port), dan hasil scan
//! file. Sepenuhnya offline - tidak ada unduhan otomatis dan daftar ini milik user sendiri.

use crate::models::NetworkConnection;
use crate::monitor::{self, MonitorState};
use crate::paths;
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::collections::{HashMap, HashSet};
use std::fs;
use std::io::Read;
use std::net::IpAddr;
use std::path::Path;
use std::sync::{Mutex, OnceLock};
use std::time::UNIX_EPOCH;

pub const IOC_SCHEMA: u32 = 1;
pub const MAX_IOC_ENTRIES: usize = 5000;
pub const MAX_IOC_IMPORT_BYTES: u64 = 512 * 1024;
pub const MAX_HASH_FILE_BYTES: u64 = 64 * 1024 * 1024;
pub const MAX_HASH_FILES_PER_SCAN: usize = 300;

#[derive(Debug, Clone, Serialize, Deserialize, Default, PartialEq, Eq)]
#[serde(rename_all = "camelCase", default)]
pub struct IocEntry {
    pub id: String,
    pub sha256: String,
    pub filename: String,
    pub port: Option<u16>,
    pub remote_ip: String,
    pub note: String,
    pub source: String,
    pub added_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct IocWatchlist {
    pub schema: u32,
    pub updated_at: String,
    pub entries: Vec<IocEntry>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct IocImportResult {
    pub added: usize,
    pub updated: usize,
    pub skipped: usize,
    pub total: usize,
    pub warnings: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct IocHit {
    pub kind: String, // "sha256" | "filename" | "remoteIp" | "port"
    pub value: String,
    pub note: String,
}

#[derive(Debug, Clone)]
pub struct IocProcessMatch {
    pub pid: u32,
    pub name: String,
    pub exe_path: String,
    pub hits: Vec<IocHit>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct IocMatch {
    pub kind: String,
    pub value: String,
    pub note: String,
    pub target: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct IocScanReport {
    pub scanned_at: String,
    pub processes_scanned: usize,
    pub connections_scanned: usize,
    pub entries: usize,
    pub matches: Vec<IocMatch>,
    pub warnings: Vec<String>,
}

fn tr<'a>(en: bool, id: &'a str, eng: &'a str) -> &'a str {
    if en { eng } else { id }
}

fn watchlist_path() -> std::path::PathBuf {
    paths::subdir("ioc").join("watchlist.json")
}

fn empty_watchlist() -> IocWatchlist {
    IocWatchlist {
        schema: IOC_SCHEMA,
        updated_at: String::new(),
        entries: Vec::new(),
    }
}

pub fn load_watchlist() -> IocWatchlist {
    match fs::read_to_string(watchlist_path()) {
        Ok(raw) => match serde_json::from_str::<IocWatchlist>(&raw) {
            Ok(mut w) => {
                w.entries.truncate(MAX_IOC_ENTRIES);
                w
            }
            Err(_) => empty_watchlist(),
        },
        Err(_) => empty_watchlist(),
    }
}

fn save_watchlist(w: &IocWatchlist) -> Result<(), String> {
    let dir = paths::subdir("ioc");
    fs::create_dir_all(&dir)
        .map_err(|e| crate::i18n::err("Gagal membuat folder IOC", "Failed to create IOC folder", e))?;
    let body = serde_json::to_string_pretty(w)
        .map_err(|e| crate::i18n::err("Gagal serialisasi watchlist", "Failed to serialize watchlist", e))?;
    fs::write(watchlist_path(), body)
        .map_err(|e| crate::i18n::err("Gagal menyimpan watchlist", "Failed to save watchlist", e))
}

pub fn remove_ioc_entry(id: &str) -> Result<IocWatchlist, String> {
    let mut watch = load_watchlist();
    let before = watch.entries.len();
    watch.entries.retain(|e| e.id != id);
    if watch.entries.len() == before {
        return Err(tr(
            crate::i18n::is_en(),
            "Entri watchlist tidak ditemukan.",
            "Watchlist entry not found.",
        )
        .to_string());
    }
    watch.schema = IOC_SCHEMA;
    watch.updated_at = paths::utc_now_rfc3339();
    save_watchlist(&watch)?;
    Ok(watch)
}

pub fn clear_watchlist() -> Result<String, String> {
    let w = empty_watchlist();
    save_watchlist(&IocWatchlist {
        updated_at: paths::utc_now_rfc3339(),
        ..w
    })?;
    Ok(tr(
        crate::i18n::is_en(),
        "Watchlist IOC dikosongkan.",
        "IOC watchlist cleared.",
    )
    .to_string())
}

// ---------------------------------------------------------------------------
// Parsing & validasi impor
// ---------------------------------------------------------------------------

#[derive(Debug, Clone, Default)]
struct RawRow {
    sha256: String,
    filename: String,
    port: String,
    remote_ip: String,
    note: String,
}

fn is_hex64(s: &str) -> bool {
    s.len() == 64 && s.chars().all(|c| c.is_ascii_hexdigit())
}

fn basename_only(raw: &str) -> String {
    let s = raw.trim().trim_matches('"');
    s.rsplit(['\\', '/']).next().unwrap_or(s).trim().to_string()
}

fn parse_csv_rows(text: &str) -> Vec<Vec<String>> {
    let mut rows: Vec<Vec<String>> = Vec::new();
    let mut row: Vec<String> = Vec::new();
    let mut field = String::new();
    let mut in_quotes = false;
    let mut chars = text.chars().peekable();
    while let Some(c) = chars.next() {
        if in_quotes {
            if c == '"' {
                if chars.peek() == Some(&'"') {
                    chars.next();
                    field.push('"');
                } else {
                    in_quotes = false;
                }
            } else {
                field.push(c);
            }
            continue;
        }
        match c {
            '"' if field.trim().is_empty() => {
                field.clear();
                in_quotes = true;
            }
            ',' => {
                row.push(field.trim().to_string());
                field.clear();
            }
            '\r' => {}
            '\n' => {
                row.push(field.trim().to_string());
                field.clear();
                if row.iter().any(|v| !v.trim().is_empty()) {
                    rows.push(std::mem::take(&mut row));
                } else {
                    row.clear();
                }
            }
            _ => field.push(c),
        }
    }
    if !field.trim().is_empty() || !row.is_empty() {
        row.push(field.trim().to_string());
        if row.iter().any(|v| !v.trim().is_empty()) {
            rows.push(row);
        }
    }
    rows
}

fn header_index(headers: &[String], names: &[&str]) -> Option<usize> {
    headers.iter().position(|h| {
        let norm = h.trim().to_ascii_lowercase().replace([' ', '-'], "_");
        names.iter().any(|n| *n == norm)
    })
}

fn parse_csv(text: &str) -> Vec<RawRow> {
    let rows = parse_csv_rows(text);
    if rows.is_empty() {
        return Vec::new();
    }
    let first_norm: Vec<String> = rows[0]
        .iter()
        .map(|h| h.trim().to_ascii_lowercase().replace([' ', '-'], "_"))
        .collect();
    let known = [
        "sha256", "hash", "filename", "file_name", "file", "name", "port", "remote_ip", "remoteip", "ip", "note", "description",
    ];
    let has_header = first_norm.iter().any(|h| known.contains(&h.as_str()));
    let (idx_sha, idx_name, idx_port, idx_ip, idx_note, data_start) = if has_header {
        (
            header_index(&rows[0], &["sha256", "hash"]),
            header_index(&rows[0], &["filename", "file_name", "file", "name"]),
            header_index(&rows[0], &["port"]),
            header_index(&rows[0], &["remote_ip", "remoteip", "ip"]),
            header_index(&rows[0], &["note", "description"]),
            1,
        )
    } else {
        (Some(0), Some(1), Some(2), Some(3), Some(4), 0)
    };
    let get = |row: &[String], idx: Option<usize>| -> String {
        idx.and_then(|i| row.get(i)).cloned().unwrap_or_default()
    };
    let mut out = Vec::new();
    for row in rows.iter().skip(data_start) {
        if row.iter().all(|v| v.trim().is_empty()) {
            continue;
        }
        out.push(RawRow {
            sha256: get(row, idx_sha),
            filename: get(row, idx_name),
            port: get(row, idx_port),
            remote_ip: get(row, idx_ip),
            note: get(row, idx_note),
        });
    }
    out
}

fn value_to_string(v: &serde_json::Value) -> String {
    match v {
        serde_json::Value::String(s) => s.clone(),
        serde_json::Value::Number(n) => n.to_string(),
        _ => String::new(),
    }
}

fn object_field(obj: &serde_json::Map<String, serde_json::Value>, names: &[&str]) -> String {
    for n in names {
        if let Some(v) = obj.get(*n) {
            let s = value_to_string(v);
            if !s.trim().is_empty() {
                return s;
            }
        }
    }
    String::new()
}

fn parse_json(text: &str) -> Result<Vec<RawRow>, String> {
    let value: serde_json::Value = serde_json::from_str(text)
        .map_err(|e| crate::i18n::err("JSON tidak valid", "Invalid JSON", e))?;
    let items: Vec<&serde_json::Value> = match &value {
        serde_json::Value::Array(a) => a.iter().collect(),
        serde_json::Value::Object(o) => {
            if let Some(arr) = o.get("entries").or_else(|| o.get("indicators")).or_else(|| o.get("iocs")).and_then(|v| v.as_array()) {
                arr.iter().collect()
            } else {
                vec![&value]
            }
        }
        _ => Vec::new(),
    };
    let mut out = Vec::new();
    for item in items {
        let Some(obj) = item.as_object() else {
            out.push(RawRow::default());
            continue;
        };
        out.push(RawRow {
            sha256: object_field(obj, &["sha256", "hash"]),
            filename: object_field(obj, &["filename", "fileName", "file_name", "file", "name"]),
            port: object_field(obj, &["port"]),
            remote_ip: object_field(obj, &["remote_ip", "remoteIp", "ip"]),
            note: object_field(obj, &["note", "description"]),
        });
    }
    Ok(out)
}

fn parse_import_text(text: &str, is_json: bool) -> Result<Vec<RawRow>, String> {
    let cleaned = text.trim_start_matches('\u{feff}');
    if is_json {
        parse_json(cleaned)
    } else {
        let trimmed = cleaned.trim_start();
        if trimmed.starts_with('[') || trimmed.starts_with('{') {
            parse_json(trimmed)
        } else {
            Ok(parse_csv(cleaned))
        }
    }
}

/// Validasi satu baris mentah menjadi entri; `Err` berisi alasan (bahasa sesuai locale).
fn normalize_row(raw: &RawRow, line_no: usize) -> Result<Option<IocEntry>, String> {
    let en = crate::i18n::is_en();
    let sha = raw.sha256.trim().trim_matches('"').to_ascii_lowercase();
    if !sha.is_empty() && !is_hex64(&sha) {
        return Err(format!(
            "{} {}: {}",
            tr(en, "baris", "row"),
            line_no,
            tr(en, "sha256 harus 64 karakter hex", "sha256 must be 64 hex characters")
        ));
    }
    let filename = basename_only(&raw.filename);
    if filename.chars().any(|c| c.is_control()) || filename.len() > 255 {
        return Err(format!(
            "{} {}: {}",
            tr(en, "baris", "row"),
            line_no,
            tr(en, "nama file tidak valid", "invalid filename")
        ));
    }
    let port_str = raw.port.trim().trim_matches('"');
    let port = if port_str.is_empty() {
        None
    } else {
        match port_str.parse::<u16>() {
            Ok(p) if p >= 1 => Some(p),
            _ => {
                return Err(format!(
                    "{} {}: {} ({})",
                    tr(en, "baris", "row"),
                    line_no,
                    tr(en, "port tidak valid (1-65535)", "invalid port (1-65535)"),
                    paths::one_line(port_str, 20)
                ))
            }
        }
    };
    let ip_str = raw.remote_ip.trim().trim_matches('"');
    let remote_ip = if ip_str.is_empty() {
        String::new()
    } else {
        match ip_str.parse::<IpAddr>() {
            Ok(ip) => ip.to_string(),
            Err(_) => {
                return Err(format!(
                    "{} {}: {} ({})",
                    tr(en, "baris", "row"),
                    line_no,
                    tr(en, "alamat IP tidak valid", "invalid IP address"),
                    paths::one_line(ip_str, 40)
                ))
            }
        }
    };
    if sha.is_empty() && filename.is_empty() && port.is_none() && remote_ip.is_empty() {
        return Ok(None);
    }
    Ok(Some(IocEntry {
        id: String::new(),
        sha256: sha,
        filename,
        port,
        remote_ip,
        note: paths::one_line(&raw.note, 200),
        source: String::new(),
        added_at: String::new(),
    }))
}

fn dedupe_key(e: &IocEntry) -> String {
    format!(
        "{}|{}|{}|{}",
        e.sha256,
        e.filename.to_ascii_lowercase(),
        e.port.map(|p| p.to_string()).unwrap_or_default(),
        e.remote_ip
    )
}

fn next_entry_number(entries: &[IocEntry]) -> u64 {
    let mut max = 0u64;
    for e in entries {
        if let Some(n) = e.id.strip_prefix("ioc-").and_then(|s| s.parse::<u64>().ok()) {
            max = max.max(n);
        }
    }
    max + 1
}

pub fn import_ioc_file(path: &str) -> Result<IocImportResult, String> {
    let trimmed = path.trim().trim_matches('"');
    if trimmed.is_empty() || crate::sysbin::is_unsafe_unc_or_control_path(trimmed) {
        return Err(tr(
            crate::i18n::is_en(),
            "Path file tidak diizinkan.",
            "File path is not allowed.",
        )
        .to_string());
    }
    let p = Path::new(trimmed);
    let meta = fs::metadata(p)
        .map_err(|e| crate::i18n::err("File IOC tidak ditemukan", "IOC file not found", e))?;
    if !meta.is_file() {
        return Err(tr(crate::i18n::is_en(), "Bukan file.", "Not a file.").to_string());
    }
    if meta.len() > MAX_IOC_IMPORT_BYTES {
        return Err(format!(
            "{} (maks {} KB)",
            tr(crate::i18n::is_en(), "File terlalu besar", "File too large"),
            MAX_IOC_IMPORT_BYTES / 1024
        ));
    }
    let bytes = fs::read(p)
        .map_err(|e| crate::i18n::err("Gagal membaca file IOC", "Failed to read IOC file", e))?;
    let text = String::from_utf8(bytes)
        .map_err(|_| tr(crate::i18n::is_en(), "File harus berenkode UTF-8", "File must be UTF-8").to_string())?;
    let lower = trimmed.to_ascii_lowercase();
    let is_json = lower.ends_with(".json");
    let raw_rows = parse_import_text(&text, is_json)?;
    let source = p
        .file_name()
        .map(|n| paths::one_line(&n.to_string_lossy(), 80))
        .unwrap_or_else(|| "import".to_string());
    import_rows(raw_rows, &source)
}

fn import_rows(raw_rows: Vec<RawRow>, source: &str) -> Result<IocImportResult, String> {
    let en = crate::i18n::is_en();
    let mut watch = load_watchlist();
    let mut index: HashMap<String, usize> = watch
        .entries
        .iter()
        .enumerate()
        .map(|(i, e)| (dedupe_key(e), i))
        .collect();
    let mut added = 0usize;
    let mut updated = 0usize;
    let mut skipped = 0usize;
    let mut warnings: Vec<String> = Vec::new();
    let now = paths::utc_now_rfc3339();
    let mut next_id = next_entry_number(&watch.entries);

    for (i, raw) in raw_rows.iter().enumerate() {
        let line_no = i + 1;
        match normalize_row(raw, line_no) {
            Ok(None) => {
                skipped += 1;
                if warnings.len() < 20 {
                    warnings.push(format!(
                        "{} {}: {}",
                        tr(en, "baris", "row"),
                        line_no,
                        tr(en, "tidak ada indikator", "no indicators")
                    ));
                }
            }
            Ok(Some(mut entry)) => {
                entry.source = source.to_string();
                entry.added_at = now.clone();
                let key = dedupe_key(&entry);
                if let Some(&existing_idx) = index.get(&key) {
                    if !entry.note.is_empty() && watch.entries[existing_idx].note != entry.note {
                        watch.entries[existing_idx].note = entry.note.clone();
                        updated += 1;
                    } else {
                        skipped += 1;
                    }
                    continue;
                }
                if watch.entries.len() >= MAX_IOC_ENTRIES {
                    skipped += 1;
                    if warnings.len() < 20 {
                        warnings.push(format!(
                            "{} (maks {})",
                            tr(en, "Batas entri watchlist tercapai", "Watchlist entry limit reached"),
                            MAX_IOC_ENTRIES
                        ));
                    }
                    continue;
                }
                entry.id = format!("ioc-{next_id}");
                next_id += 1;
                index.insert(key, watch.entries.len());
                watch.entries.push(entry);
                added += 1;
            }
            Err(msg) => {
                skipped += 1;
                if warnings.len() < 20 {
                    warnings.push(msg);
                }
            }
        }
    }

    if added == 0 && updated == 0 {
        return Err(if warnings.is_empty() {
            tr(en, "Tidak ada indikator valid di file.", "No valid indicators found in the file.").to_string()
        } else {
            format!(
                "{}: {}",
                tr(en, "Tidak ada indikator valid", "No valid indicators"),
                warnings.join("; ")
            )
        });
    }
    watch.schema = IOC_SCHEMA;
    watch.updated_at = now;
    let total = watch.entries.len();
    save_watchlist(&watch)?;
    Ok(IocImportResult {
        added,
        updated,
        skipped,
        total,
        warnings,
    })
}

// ---------------------------------------------------------------------------
// Pencocokan
// ---------------------------------------------------------------------------

fn filename_hits(e: &IocEntry, filename: &str) -> Option<IocHit> {
    if e.filename.is_empty() {
        return None;
    }
    let base = basename_only(filename).to_ascii_lowercase();
    if !base.is_empty() && base == e.filename.to_ascii_lowercase() {
        Some(IocHit {
            kind: "filename".to_string(),
            value: e.filename.clone(),
            note: e.note.clone(),
        })
    } else {
        None
    }
}

fn hash_hits(e: &IocEntry, sha256: &str) -> Option<IocHit> {
    if e.sha256.is_empty() || sha256.is_empty() {
        return None;
    }
    if e.sha256.eq_ignore_ascii_case(sha256) {
        Some(IocHit {
            kind: "sha256".to_string(),
            value: e.sha256.clone(),
            note: e.note.clone(),
        })
    } else {
        None
    }
}

fn connection_hits(e: &IocEntry, conn: &NetworkConnection) -> Vec<IocHit> {
    let mut hits = Vec::new();
    let remote = conn.remote_address.trim();
    if !e.remote_ip.is_empty() && !remote.is_empty() && remote == e.remote_ip {
        hits.push(IocHit {
            kind: "remoteIp".to_string(),
            value: e.remote_ip.clone(),
            note: e.note.clone(),
        });
    }
    if let Some(port) = e.port {
        let p = port.to_string();
        let state = conn.state.to_ascii_uppercase();
        let proto = conn.protocol.to_ascii_uppercase();
        let is_listen = state.contains("LISTEN") || proto.starts_with("UDP");
        let remote_match = conn.remote_port.trim() == p && state.contains("ESTABLISHED");
        let local_match = is_listen && conn.local_port.trim() == p;
        if remote_match || local_match {
            hits.push(IocHit {
                kind: "port".to_string(),
                value: p,
                note: e.note.clone(),
            });
        }
    }
    hits
}

pub fn format_hit_reasons(hits: &[IocHit]) -> Vec<String> {
    let mut out = Vec::new();
    for h in hits {
        let detail = if h.note.trim().is_empty() { &h.value } else { &h.note };
        // Kategori seragam untuk semua temuan watchlist (dipakai juga di UI/CSV).
        let line = format!("Watchlist match [{}]: {}", h.kind, detail);
        if !out.contains(&line) {
            out.push(line);
        }
    }
    out
}

/// Cocokkan hash/nama file terhadap watchlist (dipakai untuk hasil scan file).
pub fn match_file_reasons(sha256: &str, filename: &str) -> Vec<String> {
    let watch = load_watchlist();
    if watch.entries.is_empty() {
        return Vec::new();
    }
    let mut hits: Vec<IocHit> = Vec::new();
    for e in &watch.entries {
        if let Some(h) = hash_hits(e, sha256) {
            hits.push(h);
        }
        if let Some(h) = filename_hits(e, filename) {
            hits.push(h);
        }
    }
    format_hit_reasons(&hits)
}

/// Cocokkan path file terhadap watchlist: nama file + SHA-256 (bila watchlist punya entri hash).
/// Memakai cache hash yang sama dengan scan proses.
pub fn match_path_reasons(path: &str) -> Vec<String> {
    let watch = load_watchlist();
    if watch.entries.is_empty() || path.trim().is_empty() {
        return Vec::new();
    }
    let mut hits: Vec<IocHit> = Vec::new();
    for e in &watch.entries {
        if let Some(h) = filename_hits(e, path) {
            hits.push(h);
        }
    }
    if watchlist_has_hashes(&watch) {
        if let Some(hash) = sha256_file(Path::new(path)) {
            for e in &watch.entries {
                if let Some(h) = hash_hits(e, &hash) {
                    hits.push(h);
                }
            }
        }
    }
    format_hit_reasons(&hits)
}

/// Tambahkan anotasi "Watchlist match" ke daftar koneksi (dipanggil dari command UI).
pub fn annotate_connections(conns: &mut [NetworkConnection]) -> usize {
    let watch = load_watchlist();
    if watch.entries.is_empty() {
        return 0;
    }
    let mut matched = 0usize;
    for c in conns.iter_mut() {
        let mut hits: Vec<IocHit> = Vec::new();
        for e in &watch.entries {
            hits.extend(connection_hits(e, c));
        }
        if !hits.is_empty() {
            matched += 1;
            c.ioc_matches = format_hit_reasons(&hits);
        }
    }
    matched
}

// ---------------------------------------------------------------------------
// Hashing file dengan cache (path + ukuran + mtime)
// ---------------------------------------------------------------------------

static HASH_CACHE: OnceLock<Mutex<HashMap<String, (u64, u64, String)>>> = OnceLock::new();

fn hash_cache() -> &'static Mutex<HashMap<String, (u64, u64, String)>> {
    HASH_CACHE.get_or_init(|| Mutex::new(HashMap::new()))
}

pub(crate) fn sha256_file(path: &Path) -> Option<String> {
    let meta = fs::metadata(path).ok()?;
    if !meta.is_file() || meta.len() > MAX_HASH_FILE_BYTES {
        return None;
    }
    let modified = meta
        .modified()
        .ok()
        .and_then(|t| t.duration_since(UNIX_EPOCH).ok())
        .map(|d| d.as_secs())
        .unwrap_or(0);
    let key = path.to_string_lossy().to_ascii_lowercase();
    if let Ok(g) = hash_cache().lock() {
        if let Some((size, mtime, hash)) = g.get(&key) {
            if *size == meta.len() && *mtime == modified {
                return Some(hash.clone());
            }
        }
    }
    let mut f = fs::File::open(path).ok()?;
    let mut hasher = Sha256::new();
    let mut buf = vec![0u8; 262_144];
    loop {
        let n = f.read(&mut buf).ok()?;
        if n == 0 {
            break;
        }
        hasher.update(&buf[..n]);
    }
    let hash = hex::encode(hasher.finalize());
    if let Ok(mut g) = hash_cache().lock() {
        if g.len() > 2000 {
            g.clear();
        }
        g.insert(key, (meta.len(), modified, hash.clone()));
    }
    Some(hash)
}

fn watchlist_has_hashes(w: &IocWatchlist) -> bool {
    w.entries.iter().any(|e| !e.sha256.is_empty())
}

/// Scan proses berjalan terhadap watchlist (nama file + SHA-256 exe).
pub fn scan_process_matches(state: &Mutex<MonitorState>) -> Vec<IocProcessMatch> {
    let watch = load_watchlist();
    if watch.entries.is_empty() {
        return Vec::new();
    }
    let procs = match monitor::list_processes(state) {
        Ok(p) => p,
        Err(_) => return Vec::new(),
    };
    let want_hash = watchlist_has_hashes(&watch);
    let mut seen_exe: HashSet<String> = HashSet::new();
    let mut hashed = 0usize;
    let mut out: Vec<IocProcessMatch> = Vec::new();
    for p in procs {
        let exe = p.exe_path.trim().to_string();
        if exe.is_empty() {
            continue;
        }
        let lower = exe.to_ascii_lowercase();
        if !seen_exe.insert(lower.clone()) {
            continue;
        }
        let mut hits: Vec<IocHit> = Vec::new();
        for e in &watch.entries {
            if let Some(h) = filename_hits(e, &exe) {
                hits.push(h);
            }
        }
        if want_hash && hashed < MAX_HASH_FILES_PER_SCAN {
            hashed += 1;
            if let Some(hash) = sha256_file(Path::new(&exe)) {
                for e in &watch.entries {
                    if let Some(h) = hash_hits(e, &hash) {
                        hits.push(h);
                    }
                }
            }
        }
        if !hits.is_empty() {
            out.push(IocProcessMatch {
                pid: p.pid,
                name: p.name.clone(),
                exe_path: exe,
                hits,
            });
        }
    }
    out
}

pub fn scan_watchlist(state: &Mutex<MonitorState>) -> Result<IocScanReport, String> {
    let watch = load_watchlist();
    let scanned_at = paths::utc_now_rfc3339();
    let mut matches: Vec<IocMatch> = Vec::new();
    let mut warnings: Vec<String> = Vec::new();

    let processes_scanned = monitor::list_processes(state).map(|v| v.len()).unwrap_or(0);
    for pm in scan_process_matches(state) {
        let target = format!("PID {} ({})", pm.pid, pm.name);
        for h in &pm.hits {
            matches.push(IocMatch {
                kind: h.kind.clone(),
                value: h.value.clone(),
                note: h.note.clone(),
                target: format!("{} - {}", target, pm.exe_path),
            });
        }
    }

    let mut connections_scanned = 0usize;
    match crate::security::list_network_connections(state) {
        Ok(conns) => {
            connections_scanned = conns.len();
            for c in &conns {
                let mut hits: Vec<IocHit> = Vec::new();
                for e in &watch.entries {
                    hits.extend(connection_hits(e, c));
                }
                let target = format!(
                    "{} {}:{} -> {}:{} ({})",
                    c.protocol, c.local_address, c.local_port, c.remote_address, c.remote_port, c.process_name
                );
                for h in hits {
                    matches.push(IocMatch {
                        kind: h.kind.clone(),
                        value: h.value.clone(),
                        note: h.note.clone(),
                        target: target.clone(),
                    });
                }
            }
        }
        Err(e) => warnings.push(e),
    }

    matches.sort_by(|a, b| a.kind.cmp(&b.kind).then(a.target.cmp(&b.target)).then(a.value.cmp(&b.value)));
    matches.dedup();

    Ok(IocScanReport {
        scanned_at,
        processes_scanned,
        connections_scanned,
        entries: watch.entries.len(),
        matches,
        warnings,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_csv_with_header_and_quotes() {
        let text = "sha256,filename,port,remote_ip,note\n\"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa\",evil.exe,443,1.2.3.4,\"C2, stage 1\"\n,,8080,,port only\n";
        let rows = parse_csv(text);
        assert_eq!(rows.len(), 2);
        assert_eq!(rows[0].filename, "evil.exe");
        assert_eq!(rows[0].note, "C2, stage 1");
        assert_eq!(rows[1].port, "8080");
    }

    #[test]
    fn parses_headerless_csv() {
        let rows = parse_csv("deadbeef,evil.exe,,,\n");
        assert_eq!(rows.len(), 1);
        assert_eq!(rows[0].filename, "evil.exe");
    }

    #[test]
    fn normalizes_rows_and_rejects_bad_values() {
        let ok = RawRow {
            sha256: "A".repeat(64),
            filename: "C:\\Temp\\Bad.EXE".into(),
            port: "443".into(),
            remote_ip: "2001:0db8::1".into(),
            note: "  c2  server  ".into(),
        };
        let e = normalize_row(&ok, 1).unwrap().unwrap();
        assert_eq!(e.filename, "Bad.EXE");
        assert_eq!(e.port, Some(443));
        assert_eq!(e.remote_ip, "2001:db8::1");
        assert_eq!(e.note, "c2 server");

        let bad_hash = RawRow { sha256: "xyz".into(), ..Default::default() };
        assert!(normalize_row(&bad_hash, 2).is_err());
        let bad_port = RawRow { port: "99999".into(), ..Default::default() };
        assert!(normalize_row(&bad_port, 3).is_err());
        let bad_ip = RawRow { remote_ip: "not-an-ip".into(), ..Default::default() };
        assert!(normalize_row(&bad_ip, 4).is_err());
        assert!(normalize_row(&RawRow::default(), 5).unwrap().is_none());
    }

    #[test]
    fn parses_json_array_and_object() {
        let arr = r#"[{"sha256":"","filename":"evil.exe","port":443,"remote_ip":"1.2.3.4","note":"n"}]"#;
        let rows = parse_json(arr).unwrap();
        assert_eq!(rows.len(), 1);
        assert_eq!(rows[0].filename, "evil.exe");
        assert_eq!(rows[0].port, "443");

        let obj = r#"{"entries":[{"fileName":"a.dll","remoteIp":"5.6.7.8"}]}"#;
        let rows = parse_json(obj).unwrap();
        assert_eq!(rows.len(), 1);
        assert_eq!(rows[0].filename, "a.dll");
        assert_eq!(rows[0].remote_ip, "5.6.7.8");
    }

    fn entry(sha: &str, file: &str, port: Option<u16>, ip: &str, note: &str) -> IocEntry {
        IocEntry {
            id: "ioc-1".into(),
            sha256: sha.into(),
            filename: file.into(),
            port,
            remote_ip: ip.into(),
            note: note.into(),
            source: "test".into(),
            added_at: String::new(),
        }
    }

    fn conn(proto: &str, state: &str, local_port: &str, remote_ip: &str, remote_port: &str) -> NetworkConnection {
        NetworkConnection {
            protocol: proto.into(),
            local_address: "10.0.0.5".into(),
            local_port: local_port.into(),
            remote_address: remote_ip.into(),
            remote_port: remote_port.into(),
            state: state.into(),
            pid: 42,
            process_name: "test.exe".into(),
            ioc_matches: Vec::new(),
        }
    }

    #[test]
    fn matches_filename_and_sha_case_insensitively() {
        let e = entry(&"a".repeat(64), "Bad.EXE", None, "", "dropper");
        assert!(filename_hits(&e, "C:\\Temp\\bad.exe").is_some());
        assert!(filename_hits(&e, "good.exe").is_none());
        assert!(hash_hits(&e, &"A".repeat(64)).is_some());
        assert!(hash_hits(&e, &"b".repeat(64)).is_none());
    }

    #[test]
    fn matches_connection_by_ip_and_port() {
        let e_ip = entry("", "", None, "1.2.3.4", "c2");
        let e_port = entry("", "", Some(4444), "", "backdoor");
        let c = conn("TCP", "ESTABLISHED", "51000", "1.2.3.4", "4444");
        let hits: Vec<IocHit> = connection_hits(&e_ip, &c).into_iter().chain(connection_hits(&e_port, &c)).collect();
        assert_eq!(hits.len(), 2);
        assert_eq!(hits[0].kind, "remoteIp");
        assert_eq!(hits[1].kind, "port");

        // Port 4444 pada koneksi keluar ke IP lain tidak cocok sebagai remote port? tetap cocok via remote port.
        let c2 = conn("TCP", "ESTABLISHED", "51000", "9.9.9.9", "4444");
        assert_eq!(connection_hits(&e_port, &c2).len(), 1);

        // Port lokal listening 4444 cocok; remote port kosong tidak.
        let c3 = conn("TCP", "LISTEN", "4444", "0.0.0.0", "0");
        assert_eq!(connection_hits(&e_port, &c3).len(), 1);
        let c4 = conn("TCP", "ESTABLISHED", "51000", "9.9.9.9", "443");
        assert!(connection_hits(&e_port, &c4).is_empty());
    }

    #[test]
    fn hit_reason_uses_uniform_category_label() {
        let hits = vec![
            IocHit { kind: "filename".into(), value: "evil.exe".into(), note: String::new() },
            IocHit { kind: "sha256".into(), value: "a".repeat(64), note: "dropper".into() },
        ];
        let lines = format_hit_reasons(&hits);
        assert_eq!(lines[0], "Watchlist match [filename]: evil.exe");
        assert_eq!(lines[1], "Watchlist match [sha256]: dropper");
        // Duplikat dibuang.
        assert_eq!(format_hit_reasons(&hits).len(), 2);
        assert_eq!(format_hit_reasons(&hits[1..]).len(), 1);
    }

    #[test]
    fn dedupe_key_is_stable() {
        let a = entry("", "Evil.EXE", Some(443), "1.2.3.4", "x");
        let b = entry("", "evil.exe", Some(443), "1.2.3.4", "y");
        assert_eq!(dedupe_key(&a), dedupe_key(&b));
    }
}
