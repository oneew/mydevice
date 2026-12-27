//! F7 - Template laporan & ekspor CSV.
//!
//! - Template identitas laporan (instansi, unit, pemeriksa, referensi, catatan footer) disimpan di
//!   `%LOCALAPPDATA%\SandiDesk\templates\report.json` dan disisipkan ke laporan HTML (Evidence Pack,
//!   diff baseline) dengan CSS siap cetak (`@media print`).
//! - Ekspor CSV daftar proses, koneksi jaringan, dan startup item ke `%LOCALAPPDATA%\SandiDesk\reports\`.
//!   Semua nilai teks dinetralkan dari formula injection (CSV yang dibuka di Excel).

use crate::models::{NetworkConnection, ProcessEntry, StartupItem};
use crate::paths;
use crate::security;
use crate::monitor;
use serde::{Deserialize, Serialize};
use std::fs;
use std::path::PathBuf;

#[derive(Debug, Clone, Serialize, Deserialize, Default, PartialEq, Eq)]
#[serde(rename_all = "camelCase", default)]
pub struct ReportTemplate {
    pub organization: String,
    pub unit: String,
    pub examiner: String,
    pub reference: String,
    pub footer_note: String,
}

fn tr<'a>(en: bool, id: &'a str, eng: &'a str) -> &'a str {
    if en { eng } else { id }
}

fn template_path() -> PathBuf {
    paths::subdir("templates").join("report.json")
}

pub fn sanitize_template(t: ReportTemplate) -> ReportTemplate {
    ReportTemplate {
        organization: paths::one_line(&t.organization, 160),
        unit: paths::one_line(&t.unit, 120),
        examiner: paths::one_line(&t.examiner, 120),
        reference: paths::one_line(&t.reference, 120),
        footer_note: paths::one_line(&t.footer_note, 300),
    }
}

pub fn load_template() -> ReportTemplate {
    fs::read_to_string(template_path())
        .ok()
        .and_then(|s| serde_json::from_str::<ReportTemplate>(&s).ok())
        .map(sanitize_template)
        .unwrap_or_default()
}

pub fn save_template(t: ReportTemplate) -> Result<ReportTemplate, String> {
    let clean = sanitize_template(t);
    let dir = paths::subdir("templates");
    fs::create_dir_all(&dir)
        .map_err(|e| crate::i18n::err("Gagal membuat folder template", "Failed to create templates folder", e))?;
    let body = serde_json::to_string_pretty(&clean)
        .map_err(|e| crate::i18n::err("Gagal serialisasi template laporan", "Failed to serialize report template", e))?;
    fs::write(template_path(), body)
        .map_err(|e| crate::i18n::err("Gagal menyimpan template laporan", "Failed to save report template", e))?;
    Ok(clean)
}

/// CSS tambahan untuk kop laporan (dipakai laporan HTML Evidence Pack & diff baseline).
pub const TEMPLATE_CSS: &str = concat!(
    ".letterhead{border:1px solid #cbd5e1;background:#fff;padding:12px 14px;margin:0 0 16px;display:flex;justify-content:space-between;gap:18px;align-items:flex-start}",
    ".lh-org{font-size:16px;font-weight:700;letter-spacing:.01em}",
    ".lh-unit{font-size:12px;color:#334155;margin-top:2px}",
    ".lh-meta{text-align:right;font-size:10.5px;color:#334155;line-height:1.55}",
    ".lh-meta b{font-weight:600;color:#0f172a}",
    ".lh-foot{margin-top:8px;padding:7px 10px;border-left:3px solid #94a3b8;background:#f8fafc;color:#334155;font-size:11px}",
    "@media print{.letterhead,.lh-foot{break-inside:avoid-page}}",
);

fn html_header(t: &ReportTemplate, en: bool) -> String {
    let esc = paths::escape_html;
    let has_any = [&t.organization, &t.unit, &t.examiner, &t.reference]
        .iter()
        .any(|v| !v.trim().is_empty());
    if !has_any {
        return String::new();
    }
    let date = chrono::Local::now().format("%Y-%m-%d").to_string();
    let mut h = String::from("<div class=\"letterhead\"><div>");
    if !t.organization.trim().is_empty() {
        h.push_str(&format!("<div class=\"lh-org\">{}</div>", esc(&t.organization)));
    }
    if !t.unit.trim().is_empty() {
        h.push_str(&format!("<div class=\"lh-unit\">{}</div>", esc(&t.unit)));
    }
    h.push_str("</div><div class=\"lh-meta\">");
    if !t.reference.trim().is_empty() {
        h.push_str(&format!(
            "<div><b>{}</b>: {}</div>",
            esc(tr(en, "Referensi", "Reference")),
            esc(&t.reference)
        ));
    }
    if !t.examiner.trim().is_empty() {
        h.push_str(&format!(
            "<div><b>{}</b>: {}</div>",
            esc(tr(en, "Pemeriksa", "Examiner")),
            esc(&t.examiner)
        ));
    }
    h.push_str(&format!(
        "<div><b>{}</b>: {}</div>",
        esc(tr(en, "Tanggal", "Date")),
        esc(&date)
    ));
    h.push_str("</div></div>");
    h
}

pub fn template_header_html(t: &ReportTemplate, en: bool) -> String {
    html_header(t, en)
}

pub fn template_footer_html(t: &ReportTemplate) -> String {
    if t.footer_note.trim().is_empty() {
        return String::new();
    }
    format!("<div class=\"lh-foot\">{}</div>", paths::escape_html(&t.footer_note))
}

// ---------------------------------------------------------------------------
// CSV
// ---------------------------------------------------------------------------

/// Escape satu sel CSV: netralkan formula injection lalu kutip bila perlu.
pub fn csv_escape(raw: &str) -> String {
    let mut s = raw.to_string();
    // Cegah CSV/formula injection saat dibuka di Excel/LibreOffice.
    if let Some(first) = s.chars().next() {
        if matches!(first, '=' | '+' | '-' | '@' | '\t' | '\r') {
            s.insert(0, '\'');
        }
    }
    let needs_quote = s.contains(',') || s.contains('"') || s.contains('\n') || s.contains('\r');
    if needs_quote {
        format!("\"{}\"", s.replace('"', "\"\""))
    } else {
        s
    }
}

pub fn csv_row(fields: &[String]) -> String {
    let mut line = fields
        .iter()
        .map(|f| csv_escape(f))
        .collect::<Vec<_>>()
        .join(",");
    line.push_str("\r\n");
    line
}

pub fn write_csv(dir: &std::path::Path, stem: &str, rows: &[Vec<String>]) -> Result<String, String> {
    fs::create_dir_all(dir)
        .map_err(|e| crate::i18n::err("Gagal membuat folder laporan", "Failed to create reports folder", e))?;
    let path = paths::unique_file_path(dir, &format!("SandiDesk-{}-{}", stem, paths::local_stamp()), "csv");
    let mut out = String::from("\u{feff}");
    for row in rows {
        out.push_str(&csv_row(row));
    }
    fs::write(&path, out)
        .map_err(|e| crate::i18n::err("Gagal menulis file CSV", "Failed to write CSV file", e))?;
    Ok(path.to_string_lossy().into_owned())
}

fn data_dir() -> PathBuf {
    paths::reports_dir()
}

fn process_rows(list: &[ProcessEntry]) -> Vec<Vec<String>> {
    let mut rows = vec![vec![
        "pid".into(),
        "parentPid".into(),
        "name".into(),
        "cpuUsagePercent".into(),
        "memoryBytes".into(),
        "diskReadBytes".into(),
        "diskWrittenBytes".into(),
        "status".into(),
        "exePath".into(),
    ]];
    for p in list {
        rows.push(vec![
            p.pid.to_string(),
            p.parent_pid.map(|v| v.to_string()).unwrap_or_default(),
            p.name.clone(),
            format!("{:.1}", p.cpu_usage),
            p.memory_bytes.to_string(),
            p.disk_read_bytes.to_string(),
            p.disk_written_bytes.to_string(),
            p.status.clone(),
            p.exe_path.clone(),
        ]);
    }
    rows
}

fn connection_rows(list: &[NetworkConnection]) -> Vec<Vec<String>> {
    let mut rows = vec![vec![
        "protocol".into(),
        "localAddress".into(),
        "localPort".into(),
        "remoteAddress".into(),
        "remotePort".into(),
        "state".into(),
        "pid".into(),
        "processName".into(),
        "iocMatches".into(),
    ]];
    for c in list {
        rows.push(vec![
            c.protocol.clone(),
            c.local_address.clone(),
            c.local_port.clone(),
            c.remote_address.clone(),
            c.remote_port.clone(),
            c.state.clone(),
            c.pid.to_string(),
            c.process_name.clone(),
            c.ioc_matches.join(" | "),
        ]);
    }
    rows
}

fn startup_rows(list: &[StartupItem]) -> Vec<Vec<String>> {
    let mut rows = vec![vec![
        "id".into(),
        "name".into(),
        "location".into(),
        "scope".into(),
        "command".into(),
        "impact".into(),
        "impactReason".into(),
        "canDelete".into(),
        "enabled".into(),
        "signatureStatus".into(),
        "publisher".into(),
    ]];
    for s in list {
        rows.push(vec![
            s.id.clone(),
            s.name.clone(),
            s.location.clone(),
            s.scope.clone(),
            s.command.clone(),
            s.impact.clone(),
            s.impact_reason.clone(),
            s.can_delete.to_string(),
            s.enabled.to_string(),
            s.signature_status.clone(),
            s.publisher.clone(),
        ]);
    }
    rows
}

pub fn export_processes_csv(state: &std::sync::Mutex<monitor::MonitorState>) -> Result<String, String> {
    let list = monitor::list_processes(state)?;
    write_csv(&data_dir(), "Processes", &process_rows(&list))
}

pub fn export_connections_csv(state: &std::sync::Mutex<monitor::MonitorState>) -> Result<String, String> {
    let mut list = security::list_network_connections(state)?;
    crate::ioc::annotate_connections(&mut list);
    write_csv(&data_dir(), "Connections", &connection_rows(&list))
}

pub fn export_startup_csv() -> Result<String, String> {
    let list = security::list_startup_items();
    write_csv(&data_dir(), "Startup", &startup_rows(&list))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn csv_escape_quotes_and_neutralizes_formulas() {
        assert_eq!(csv_escape("plain"), "plain");
        assert_eq!(csv_escape("a,b"), "\"a,b\"");
        assert_eq!(csv_escape("say \"hi\""), "\"say \"\"hi\"\"\"");
        assert_eq!(csv_escape("=cmd|' /C calc'!A0"), "'=cmd|' /C calc'!A0");
        assert_eq!(csv_escape("+SUM(A1)"), "'+SUM(A1)");
        assert_eq!(csv_escape("-1+1"), "'-1+1");
        assert_eq!(csv_escape("@evil"), "'@evil");
    }

    #[test]
    fn csv_row_has_crlf_and_escapes_each_cell() {
        let line = csv_row(&["a".into(), "b,c".into()]);
        assert_eq!(line, "a,\"b,c\"\r\n");
    }

    #[test]
    fn template_header_escapes_html_and_hides_when_empty() {
        assert!(template_header_html(&ReportTemplate::default(), false).is_empty());
        let t = ReportTemplate {
            organization: "Dinas <script>".into(),
            unit: "Unit A & B".into(),
            examiner: "Budi".into(),
            reference: "REF-1".into(),
            footer_note: "Rahasia".into(),
        };
        let html = template_header_html(&t, false);
        assert!(html.contains("Dinas &lt;script&gt;"));
        assert!(!html.contains("<script>"));
        assert!(html.contains("REF-1"));
        assert!(html.contains("Budi"));
        assert!(template_footer_html(&t).contains("Rahasia"));
    }

    #[test]
    fn sanitize_template_collapses_newlines_and_truncates() {
        let t = sanitize_template(ReportTemplate {
            organization: "  Instansi\nPusat  ".into(),
            unit: "x".repeat(300),
            examiner: "A".into(),
            reference: "".into(),
            footer_note: "catatan\nbaris".into(),
        });
        assert_eq!(t.organization, "Instansi Pusat");
        assert!(t.unit.chars().count() <= 120);
        assert_eq!(t.footer_note, "catatan baris");
    }

    #[test]
    fn connection_rows_include_ioc_matches() {
        let c = NetworkConnection {
            protocol: "TCP".into(),
            local_address: "10.0.0.2".into(),
            local_port: "50000".into(),
            remote_address: "1.2.3.4".into(),
            remote_port: "443".into(),
            state: "ESTABLISHED".into(),
            pid: 99,
            process_name: "x.exe".into(),
            ioc_matches: vec!["Watchlist match [remoteIp]: c2".into()],
        };
        let rows = connection_rows(&[c]);
        assert_eq!(rows.len(), 2);
        assert!(rows[1][8].contains("Watchlist"));
    }
}
