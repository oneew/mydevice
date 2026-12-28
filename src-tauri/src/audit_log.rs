//! F3 - Audit Trail lokal (append-only JSONL per bulan).
//! Lokasi: `%LOCALAPPDATA%\SandiDesk\audit\actions-YYYY-MM.jsonl`.
//! UI hanya bisa membaca/mengekspor; tidak ada command untuk mengedit/menghapus log.

use crate::paths;
use serde::{Deserialize, Serialize};
use std::fs::{self, OpenOptions};
use std::io::Write;
use std::path::{Path, PathBuf};

pub const DEFAULT_LIMIT: usize = 500;
pub const MAX_QUERY_LIMIT: usize = 2_000;
const MAX_EXPORT_ROWS: usize = 100_000;

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct AuditEntry {
    pub ts: String,
    pub action: String,
    pub target: String,
    #[serde(default)]
    pub params_summary: String,
    pub result: String,
    pub elevated: bool,
    pub app_version: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AuditLogReport {
    pub selected_month: String,
    pub available_months: Vec<String>,
    pub entries: Vec<AuditEntry>,
    pub total_matched: usize,
    pub returned: usize,
    pub truncated: bool,
    pub malformed_lines: usize,
    pub actions: Vec<String>,
    pub file_path: String,
}

pub fn valid_month(month: &str) -> bool {
    let b = month.as_bytes();
    if b.len() != 7 || b[4] != b'-' {
        return false;
    }
    if !b[..4].iter().all(|c| c.is_ascii_digit()) {
        return false;
    }
    matches!(&month[5..], "01" | "02" | "03" | "04" | "05" | "06" | "07" | "08" | "09" | "10" | "11" | "12")
}

fn month_file(dir: &Path, month: &str) -> PathBuf {
    dir.join(format!("actions-{month}.jsonl"))
}

fn list_months(dir: &Path) -> Vec<String> {
    let mut months: Vec<String> = Vec::new();
    let Ok(rd) = fs::read_dir(dir) else {
        return months;
    };
    for entry in rd.flatten() {
        let name = entry.file_name();
        let name = name.to_string_lossy();
        if let Some(rest) = name.strip_prefix("actions-") {
            if let Some(month) = rest.strip_suffix(".jsonl") {
                if valid_month(month) {
                    months.push(month.to_string());
                }
            }
        }
    }
    months.sort();
    months.reverse();
    months
}

fn read_month(dir: &Path, month: &str) -> (Vec<AuditEntry>, usize) {
    let path = month_file(dir, month);
    let Ok(content) = fs::read_to_string(&path) else {
        return (Vec::new(), 0);
    };
    let mut entries = Vec::new();
    let mut malformed = 0usize;
    for line in content.lines() {
        let trimmed = line.trim();
        if trimmed.is_empty() {
            continue;
        }
        match serde_json::from_str::<AuditEntry>(trimmed) {
            Ok(entry) => entries.push(entry),
            Err(_) => malformed += 1,
        }
    }
    (entries, malformed)
}

fn matches_filters(entry: &AuditEntry, action_filter: &str, query_lower: &str) -> bool {
    if !action_filter.is_empty() && !entry.action.eq_ignore_ascii_case(action_filter) {
        return false;
    }
    if !query_lower.is_empty() {
        let haystack = format!(
            "{}\n{}\n{}\n{}\n{}",
            entry.ts, entry.action, entry.target, entry.params_summary, entry.result
        )
        .to_ascii_lowercase();
        if !haystack.contains(query_lower) {
            return false;
        }
    }
    true
}

/// Membaca audit trail dengan filter bulan/aksi/pencarian. Entri terbaru tampil lebih dulu.
pub fn query_impl(
    dir: &Path,
    month: Option<&str>,
    search: Option<&str>,
    action: Option<&str>,
    limit: Option<u32>,
) -> Result<AuditLogReport, String> {
    let months = list_months(dir);
    let selected = match month.map(str::trim).filter(|m| !m.is_empty()) {
        Some(m) => {
            if !valid_month(m) {
                return Err(crate::i18n::tr(
                    "Format bulan tidak valid (gunakan YYYY-MM)",
                    "Invalid month format (use YYYY-MM)",
                )
                .to_string());
            }
            m.to_string()
        }
        None => months
            .first()
            .cloned()
            .unwrap_or_else(paths::local_month),
    };

    let (all_entries, malformed) = read_month(dir, &selected);

    let mut actions: Vec<String> = all_entries
        .iter()
        .map(|e| e.action.clone())
        .collect::<std::collections::BTreeSet<_>>()
        .into_iter()
        .collect();
    actions.sort();

    let action_filter = action.unwrap_or("").trim().to_string();
    let query_lower = search.unwrap_or("").trim().to_ascii_lowercase();

    let mut filtered: Vec<AuditEntry> = all_entries
        .into_iter()
        .rev()
        .filter(|e| matches_filters(e, &action_filter, &query_lower))
        .collect();
    let total_matched = filtered.len();
    let lim = limit
        .map(|l| l as usize)
        .unwrap_or(DEFAULT_LIMIT)
        .clamp(1, MAX_QUERY_LIMIT);
    let truncated = total_matched > lim;
    filtered.truncate(lim);
    let returned = filtered.len();

    Ok(AuditLogReport {
        selected_month: selected.clone(),
        available_months: months,
        entries: filtered,
        total_matched,
        returned,
        truncated,
        malformed_lines: malformed,
        actions,
        file_path: month_file(dir, &selected).to_string_lossy().into_owned(),
    })
}

pub fn query(
    month: Option<String>,
    search: Option<String>,
    action: Option<String>,
    limit: Option<u32>,
) -> Result<AuditLogReport, String> {
    query_impl(
        &paths::audit_dir(),
        month.as_deref(),
        search.as_deref(),
        action.as_deref(),
        limit,
    )
}

pub fn append_entry_in(dir: &Path, entry: &AuditEntry) -> Result<(), String> {
    if !valid_month(entry_month(entry)) {
        return Err("invalid audit month".to_string());
    }
    fs::create_dir_all(dir).map_err(|e| format!("gagal membuat folder audit: {e}"))?;
    let path = month_file(dir, entry_month(entry));
    let mut line = serde_json::to_string(entry).map_err(|e| format!("gagal serialisasi audit: {e}"))?;
    line.push('\n');
    let mut file = OpenOptions::new()
        .create(true)
        .append(true)
        .open(&path)
        .map_err(|e| format!("gagal membuka file audit: {e}"))?;
    file.write_all(line.as_bytes())
        .map_err(|e| format!("gagal menulis audit: {e}"))
}

/// Bulan file mengikuti waktu lokal saat entri dicatat (ts tetap UTC RFC3339).
fn entry_month(entry: &AuditEntry) -> &str {
    // File bulan mengikuti timestamp UTC pada entri (aman untuk test & deterministik).
    // Query memakai bulan file yang sama sehingga tidak ada entri yang "hilang" di tepi bulan.
    entry
        .ts
        .get(..7)
        .filter(|m| valid_month(m))
        .unwrap_or("")
}

/// Catat aksi ke audit trail. Tidak pernah menggagalkan aksi utama (hanya stderr bila gagal).
pub fn record(action: &str, target: &str, params_summary: &str, result: &str) {
    let entry = AuditEntry {
        ts: paths::utc_now_rfc3339(),
        action: paths::one_line(action, 80),
        target: paths::one_line(target, 200),
        params_summary: paths::one_line(params_summary, 240),
        result: paths::one_line(result, 80),
        elevated: crate::monitor::check_is_admin(),
        app_version: env!("CARGO_PKG_VERSION").to_string(),
    };
    if let Err(e) = append_entry_in(&paths::audit_dir(), &entry) {
        eprintln!("[audit] gagal menulis audit trail: {e}");
    }
}

/// Beberapa entri terbaru dari bulan terbaru (untuk lampiran Evidence Pack).
pub fn recent(limit: usize) -> Vec<AuditEntry> {
    let dir = paths::audit_dir();
    let Some(month) = list_months(&dir).into_iter().next() else {
        return Vec::new();
    };
    let (entries, _) = read_month(&dir, &month);
    let mut out: Vec<AuditEntry> = entries.into_iter().rev().take(limit).collect();
    out.reverse(); // kronologis untuk laporan
    out
}

fn csv_field(value: &str) -> String {
    if value.contains([',', '"', '\n', '\r']) {
        format!("\"{}\"", value.replace('"', "\"\""))
    } else {
        value.to_string()
    }
}

pub fn entries_to_csv(entries: &[AuditEntry]) -> String {
    let mut out = String::from("\u{feff}ts,action,target,paramsSummary,result,elevated,appVersion\r\n");
    for e in entries {
        out.push_str(&csv_field(&e.ts));
        out.push(',');
        out.push_str(&csv_field(&e.action));
        out.push(',');
        out.push_str(&csv_field(&e.target));
        out.push(',');
        out.push_str(&csv_field(&e.params_summary));
        out.push(',');
        out.push_str(&csv_field(&e.result));
        out.push(',');
        out.push_str(if e.elevated { "true" } else { "false" });
        out.push(',');
        out.push_str(&csv_field(&e.app_version));
        out.push_str("\r\n");
    }
    out
}

pub fn export_impl(
    audit_dir: &Path,
    reports_dir: &Path,
    month: Option<&str>,
    search: Option<&str>,
    action: Option<&str>,
    format: &str,
) -> Result<String, String> {
    let fmt = format.trim().to_ascii_lowercase();
    if fmt != "csv" && fmt != "json" {
        return Err(crate::i18n::tr(
            "Format ekspor tidak didukung (gunakan csv atau json)",
            "Unsupported export format (use csv or json)",
        )
        .to_string());
    }
    let months = list_months(audit_dir);
    let selected = match month.map(str::trim).filter(|m| !m.is_empty()) {
        Some(m) => {
            if !valid_month(m) {
                return Err(crate::i18n::tr(
                    "Format bulan tidak valid (gunakan YYYY-MM)",
                    "Invalid month format (use YYYY-MM)",
                )
                .to_string());
            }
            m.to_string()
        }
        None => months.first().cloned().unwrap_or_else(paths::local_month),
    };
    let (all_entries, _) = read_month(audit_dir, &selected);
    let action_filter = action.unwrap_or("").trim().to_string();
    let query_lower = search.unwrap_or("").trim().to_ascii_lowercase();
    let rows: Vec<AuditEntry> = all_entries
        .into_iter()
        .filter(|e| matches_filters(e, &action_filter, &query_lower))
        .take(MAX_EXPORT_ROWS)
        .collect();

    fs::create_dir_all(reports_dir).map_err(|e| format!("gagal membuat folder laporan: {e}"))?;
    let path = paths::unique_file_path(
        reports_dir,
        &format!("SandiDesk-Audit-{selected}-{}", paths::local_stamp()),
        &fmt,
    );
    let body = if fmt == "csv" {
        entries_to_csv(&rows)
    } else {
        serde_json::to_string_pretty(&rows).map_err(|e| format!("gagal serialisasi JSON: {e}"))?
    };
    fs::write(&path, body).map_err(|e| format!("gagal menulis ekspor audit: {e}"))?;
    Ok(path.to_string_lossy().into_owned())
}

pub fn export(
    month: Option<String>,
    search: Option<String>,
    action: Option<String>,
    format: String,
) -> Result<String, String> {
    export_impl(
        &paths::audit_dir(),
        &paths::reports_dir(),
        month.as_deref(),
        search.as_deref(),
        action.as_deref(),
        &format,
    )
}

#[cfg(test)]
mod tests {
    use super::*;

    fn temp_dir(tag: &str) -> PathBuf {
        let dir = std::env::temp_dir().join(format!(
            "sandidesk-audit-{tag}-{}-{}",
            std::process::id(),
            std::time::SystemTime::now()
                .duration_since(std::time::UNIX_EPOCH)
                .map(|d| d.as_nanos())
                .unwrap_or(0)
        ));
        fs::create_dir_all(&dir).unwrap();
        dir
    }

    fn sample(ts: &str, action: &str, target: &str) -> AuditEntry {
        AuditEntry {
            ts: ts.to_string(),
            action: action.to_string(),
            target: target.to_string(),
            params_summary: "param, \"quoted\"".to_string(),
            result: "ok".to_string(),
            elevated: true,
            app_version: "3.2.0".to_string(),
        }
    }

    #[test]
    fn validates_month_format() {
        assert!(valid_month("2026-12"));
        assert!(valid_month("2026-01"));
        assert!(!valid_month("2026-13"));
        assert!(!valid_month("2026-00"));
        assert!(!valid_month("26-12"));
        assert!(!valid_month("../2026-12"));
    }

    #[test]
    fn appends_reads_filters_and_keeps_newest_first() {
        let dir = temp_dir("query");
        append_entry_in(&dir, &sample("2026-12-01T10:00:00Z", "firewall.block", "a.exe")).unwrap();
        append_entry_in(&dir, &sample("2026-12-02T10:00:00Z", "process.kill", "b.exe")).unwrap();
        append_entry_in(&dir, &sample("2026-12-03T10:00:00Z", "firewall.block", "c.exe")).unwrap();
        fs::write(dir.join("actions-2026-12.jsonl"), format!("{}\nnot-json\n", fs::read_to_string(dir.join("actions-2026-12.jsonl")).unwrap())).unwrap();
        fs::write(dir.join("actions-2026-11.jsonl"), format!("{}\n", serde_json::to_string(&sample("2026-11-05T10:00:00Z", "clean.run", "temp")).unwrap())).unwrap();

        let report = query_impl(&dir, None, None, None, Some(2)).unwrap();
        assert_eq!(report.selected_month, "2026-12");
        assert_eq!(report.available_months, vec!["2026-12", "2026-11"]);
        assert_eq!(report.total_matched, 3);
        assert_eq!(report.returned, 2);
        assert!(report.truncated);
        assert_eq!(report.entries[0].target, "c.exe");
        assert_eq!(report.entries[1].target, "b.exe");
        assert_eq!(report.malformed_lines, 1);
        assert_eq!(report.actions, vec!["firewall.block", "process.kill"]);

        let filtered = query_impl(&dir, Some("2026-12"), Some("C.EXE"), Some("firewall.block"), None).unwrap();
        assert_eq!(filtered.total_matched, 1);
        assert_eq!(filtered.entries[0].action, "firewall.block");

        let nov = query_impl(&dir, Some("2026-11"), None, None, None).unwrap();
        assert_eq!(nov.entries[0].action, "clean.run");

        assert!(query_impl(&dir, Some("2026-99"), None, None, None).is_err());
        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn exports_valid_csv_and_json() {
        let dir = temp_dir("export");
        let reports = dir.join("reports");
        append_entry_in(&dir, &sample("2026-12-01T10:00:00Z", "clean.run", "C:\\Temp")).unwrap();
        let csv_path = export_impl(&dir, &reports, Some("2026-12"), None, None, "csv").unwrap();
        let csv = fs::read_to_string(&csv_path).unwrap();
        assert!(csv.starts_with('\u{feff}'));
        assert!(csv.contains("\"param, \"\"quoted\"\"\""));
        assert!(csv.contains("clean.run"));
        let json_path = export_impl(&dir, &reports, None, None, None, "json").unwrap();
        let parsed: Vec<AuditEntry> = serde_json::from_str(&fs::read_to_string(json_path).unwrap()).unwrap();
        assert_eq!(parsed.len(), 1);
        assert!(export_impl(&dir, &reports, None, None, None, "exe").is_err());
        let _ = fs::remove_dir_all(&dir);
    }
}
