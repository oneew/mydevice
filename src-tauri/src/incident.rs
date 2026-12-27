//! F8 - Incident Report gabungan (Evidence Pack + Audit Trail + Hardening + Baseline Diff).
//!
//! Satu tombol menghasilkan bundel laporan insiden mandiri di
//! `%LOCALAPPDATA%\SandiDesk\reports\incident\IR-YYYYMMDD-HHMMSS\`:
//! - `incident.html` - laporan siap cetak (Ctrl+P / Save as PDF), dwibahasa ID/EN,
//! - `incident.json` - data lengkap (snapshot bukti teredaksi, hardening, drift baseline, audit),
//! - `manifest.json` + `manifest.sha256` - checksum SHA-256 untuk integritas.
//!
//! Alur: membuat Evidence Pack lengkap lebih dulu (reuse generator & redaksi F1), lalu
//! menggabungkan metrik hardening, diff baseline terbaru terhadap kondisi live, dan
//! entri terbaru Audit Trail ke dalam satu dokumen. Semua data lokal; tidak ada jaringan.

use crate::audit_log::AuditEntry;
use crate::{audit_log, baseline, evidence, hardening, paths, reports};
use serde::{Deserialize, Serialize};
use std::fs;
use std::path::Path;
use std::sync::Mutex;

pub const INCIDENT_SCHEMA: u32 = 1;
const AUDIT_SECTION_LIMIT: usize = 200;

// ---------------------------------------------------------------------------
// Tipe data
// ---------------------------------------------------------------------------

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase", default)]
pub struct IncidentMetadata {
    pub report_id: String,
    pub generated_at: String,
    pub tool: String,
    pub app_version: String,
    pub language: String,
    pub case_ref: String,
    pub examiner: String,
    pub organization: String,
    pub notes: String,
    pub redacted_fields: Vec<String>,
    pub warnings: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct IncidentEvidenceRef {
    pub pack_id: String,
    pub directory: String,
    pub manifest_sha256: String,
    pub total_bytes: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct IncidentReportData {
    pub schema: u32,
    pub metadata: IncidentMetadata,
    pub evidence_ref: IncidentEvidenceRef,
    pub evidence: evidence::EvidenceData,
    pub hardening: Option<hardening::HardeningReport>,
    pub baseline: Option<baseline::BaselineDiffReport>,
    pub audit_entries: Vec<AuditEntry>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct IncidentManifestFile {
    pub path: String,
    pub size_bytes: u64,
    pub sha256: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct IncidentManifest {
    pub schema: u32,
    pub report_id: String,
    pub generated_at: String,
    pub tool: String,
    pub app_version: String,
    pub case_ref: String,
    pub examiner: String,
    pub organization: String,
    pub redacted_fields: Vec<String>,
    pub evidence_pack_id: String,
    pub evidence_manifest_sha256: String,
    pub files: Vec<IncidentManifestFile>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct IncidentReportResult {
    pub report_id: String,
    pub directory: String,
    pub html_path: String,
    pub json_path: String,
    pub manifest_path: String,
    pub checksum_path: String,
    pub manifest_sha256: String,
    pub total_bytes: u64,
    pub evidence_pack_id: String,
    pub evidence_directory: String,
    pub hardening_score: Option<u8>,
    pub security_score: Option<u8>,
    pub baseline_id: Option<String>,
    pub baseline_has_drift: bool,
    pub baseline_total_changes: usize,
    pub audit_count: usize,
    pub redacted_fields: Vec<String>,
    pub warnings: Vec<String>,
}

// ---------------------------------------------------------------------------
// Helper
// ---------------------------------------------------------------------------

fn localized_err(id: &str, en: &str, detail: impl std::fmt::Display) -> String {
    if crate::i18n::is_en() {
        format!("{en}: {detail}")
    } else {
        format!("{id}: {detail}")
    }
}

fn next_report_id(dir: &Path, stamp: &str) -> String {
    let first = format!("IR-{stamp}");
    if !dir.join(&first).exists() {
        return first;
    }
    for i in 2..10_000u32 {
        let candidate = format!("IR-{stamp}-{i}");
        if !dir.join(&candidate).exists() {
            return candidate;
        }
    }
    format!("IR-{stamp}-{}", std::process::id())
}

fn yes_no(en: bool, b: bool) -> &'static str {
    match (b, en) {
        (true, false) => "Ya",
        (true, true) => "Yes",
        (false, false) => "Tidak",
        (false, true) => "No",
    }
}

fn fmt_secs(secs: u64) -> String {
    let d = secs / 86_400;
    let h = (secs % 86_400) / 3_600;
    let m = (secs % 3_600) / 60;
    format!("{d}h {h}j {m}m")
}

fn badge_class(status: &str) -> &'static str {
    match status {
        "ok" | "Valid" | "success" | "ok " => "b-ok",
        "recommend" | "warn" => "b-warn",
        "fail" | "error" | "failed" => "b-fail",
        _ => "b-muted",
    }
}

fn hardening_status_label(status: &str, en: bool) -> &'static str {
    match (status, en) {
        ("ok", false) => "Aman",
        ("ok", true) => "OK",
        ("recommend", false) => "Rekomendasi",
        ("recommend", true) => "Recommend",
        ("fail", false) => "Gagal",
        ("fail", true) => "Fail",
        ("unknown", false) => "Tidak diketahui",
        ("unknown", true) => "Unknown",
        (_, false) => "Lainnya",
        (_, true) => "Other",
    }
}

// ---------------------------------------------------------------------------
// Render HTML
// ---------------------------------------------------------------------------

fn render_incident_html(data: &IncidentReportData, en: bool) -> String {
    let esc = |s: &str| paths::escape_html(s);
    let m = &data.metadata;
    let mut h = String::new();
    h.push_str("<!DOCTYPE html><html lang=\"");
    h.push_str(if en { "en" } else { "id" });
    h.push_str("\"><head><meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width, initial-scale=1\">");
    h.push_str("<title>SandiDesk - Incident Report ");
    h.push_str(&esc(&m.report_id));
    h.push_str("</title><style>");
    h.push_str(concat!(
        "*{box-sizing:border-box}",
        "body{margin:0;background:#f8fafc;color:#0f172a;font:12.5px/1.5 'Segoe UI',system-ui,sans-serif}",
        ".page{max-width:1100px;margin:0 auto;padding:26px 32px 44px}",
        "header{border-bottom:2px solid #0f172a;padding-bottom:12px;margin-bottom:14px}",
        ".kicker{font:700 10px/1 monospace;letter-spacing:.12em;color:#1d4ed8;margin-bottom:6px}",
        "header h1{font-size:22px;margin:0 0 4px;letter-spacing:-.01em}",
        "header p{margin:0;color:#475569}",
        "h2{font-size:15px;margin:22px 0 8px;padding-bottom:5px;border-bottom:1px solid #cbd5e1}",
        "h3{font-size:13px;margin:14px 0 6px}",
        ".cards{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px;margin:14px 0 8px}",
        ".card{border:1px solid #cbd5e1;background:#fff;padding:10px 12px}",
        ".card .lbl{font-size:10px;text-transform:uppercase;letter-spacing:.06em;color:#64748b}",
        ".card .val{font-size:20px;font-weight:700;margin-top:2px}",
        ".card .sub{font-size:10.5px;color:#64748b}",
        ".meta{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));border:1px solid #cbd5e1;background:#fff;margin:12px 0}",
        ".meta div{padding:6px 10px;border-bottom:1px solid #e2e8f0}",
        ".meta .k{font-size:10px;text-transform:uppercase;letter-spacing:.05em;color:#64748b}",
        ".meta .v{font-size:12px;word-break:break-word}",
        "table{width:100%;border-collapse:collapse;background:#fff;border:1px solid #cbd5e1;margin:8px 0 12px}",
        "th{background:#f1f5f9;text-align:left;font-size:10px;text-transform:uppercase;letter-spacing:.05em;color:#475569;padding:6px 8px;border-bottom:1px solid #cbd5e1}",
        "td{padding:5px 8px;border-bottom:1px solid #e2e8f0;vertical-align:top;font-size:11.5px;word-break:break-word}",
        "tr:last-child td{border-bottom:none}",
        ".mono{font-family:Consolas,'Cascadia Mono',monospace;font-size:11px}",
        ".badge{display:inline-block;padding:1px 6px;border:1px solid;font-size:10px;font-weight:700;text-transform:uppercase;letter-spacing:.03em;white-space:nowrap}",
        ".b-ok{color:#166534;border-color:#86efac;background:#f0fdf4}",
        ".b-warn{color:#92400e;border-color:#fcd34d;background:#fffbeb}",
        ".b-fail{color:#991b1b;border-color:#fca5a5;background:#fef2f2}",
        ".b-muted{color:#475569;border-color:#cbd5e1;background:#f8fafc}",
        ".note{border-left:3px solid #94a3b8;background:#f1f5f9;padding:8px 10px;color:#334155;font-size:11.5px;margin:8px 0}",
        ".warn{border-left-color:#f59e0b;background:#fffbeb;color:#78350f}",
        "code{font-family:Consolas,'Cascadia Mono',monospace;font-size:11px;background:#f1f5f9;padding:1px 4px}",
        "footer{margin-top:26px;padding-top:10px;border-top:1px solid #cbd5e1;color:#64748b;font-size:10.5px}",
        "@media print{body{background:#fff}.page{max-width:none;padding:0}tr{break-inside:avoid-page}h2{break-after:avoid-page}}",
    ));
    h.push_str(reports::TEMPLATE_CSS);
    h.push_str("</style></head><body><div class=\"page\">");

    let tpl = reports::load_template();
    h.push_str(&reports::template_header_html(&tpl, en));

    let ev = &data.evidence;
    let hard = data.hardening.as_ref();
    let sec_score = ev.security_audit.as_ref().map(|a| a.score);

    h.push_str("<header><div class=\"kicker\">SANDIDESK // INCIDENT REPORT</div><h1>");
    h.push_str(if en { "Combined Incident Report" } else { "Laporan Insiden Gabungan" });
    h.push_str("</h1><p>");
    h.push_str(&esc(&m.report_id));
    h.push_str(" &middot; ");
    h.push_str(if en { "Generated" } else { "Dibuat" });
    h.push_str(": ");
    h.push_str(&esc(&m.generated_at));
    if !m.case_ref.trim().is_empty() {
        h.push_str(" &middot; ");
        h.push_str(if en { "Case" } else { "Kasus" });
        h.push_str(": ");
        h.push_str(&esc(&m.case_ref));
    }
    h.push_str("</p></header>");

    // Ringkasan kartu
    let drift_total = data
        .baseline
        .as_ref()
        .map(|b| b.total_added + b.total_removed + b.total_changed)
        .unwrap_or(0);
    h.push_str("<div class=\"cards\">");
    h.push_str(&format!(
        "<div class=\"card\"><div class=\"lbl\">{}</div><div class=\"val\">{}</div><div class=\"sub\">{}</div></div>",
        if en { "Hardening Score" } else { "Skor Hardening" },
        hard.map(|r| r.score.to_string()).unwrap_or_else(|| "-".to_string()),
        hard.map(|r| format!(
            "{} OK &middot; {} {} &middot; {} {}",
            r.counts.ok,
            r.counts.recommend,
            if en { "rec" } else { "rekom" },
            r.counts.fail,
            if en { "fail" } else { "gagal" }
        ))
        .unwrap_or_else(|| if en { "not collected".into() } else { "tidak tersedia".into() })
    ));
    h.push_str(&format!(
        "<div class=\"card\"><div class=\"lbl\">{}</div><div class=\"val\">{}</div><div class=\"sub\">{}</div></div>",
        if en { "Security Audit" } else { "Audit Keamanan" },
        sec_score.map(|s| s.to_string()).unwrap_or_else(|| "-".to_string()),
        if sec_score.is_some() {
            if en { "score / 100" } else { "skor / 100" }
        } else if en { "not collected" } else { "tidak tersedia" }
    ));
    if data.baseline.is_some() {
        h.push_str(&format!(
            "<div class=\"card\"><div class=\"lbl\">{}</div><div class=\"val\">{}</div><div class=\"sub\">{} {} &middot; {} {} &middot; {} {}</div></div>",
            if en { "Baseline Drift" } else { "Drift Baseline" },
            drift_total,
            data.baseline.as_ref().unwrap().total_added,
            if en { "added" } else { "baru" },
            data.baseline.as_ref().unwrap().total_removed,
            if en { "removed" } else { "dihapus" },
            data.baseline.as_ref().unwrap().total_changed,
            if en { "changed" } else { "berubah" }
        ));
    } else {
        h.push_str(&format!(
            "<div class=\"card\"><div class=\"lbl\">{}</div><div class=\"val\">-</div><div class=\"sub\">{}</div></div>",
            if en { "Baseline Drift" } else { "Drift Baseline" },
            if en { "no baseline yet" } else { "belum ada baseline" }
        ));
    }
    h.push_str(&format!(
        "<div class=\"card\"><div class=\"lbl\">{}</div><div class=\"val\">{}</div><div class=\"sub\">{}</div></div>",
        if en { "Audit Entries" } else { "Entri Audit" },
        data.audit_entries.len(),
        if en { "recent events" } else { "kejadian terbaru" }
    ));
    h.push_str("</div>");

    // Metadata tabel
    let meta_row = |k: &str, v: &str| -> String {
        format!(
            "<div><div class=\"k\">{}</div><div class=\"v\">{}</div></div>",
            esc(k),
            if v.trim().is_empty() { "-" } else { v }.to_string()
        )
    };
    h.push_str("<div class=\"meta\">");
    h.push_str(&meta_row(if en { "Report ID" } else { "ID Laporan" }, &esc(&m.report_id)));
    h.push_str(&meta_row(if en { "Generated At (UTC)" } else { "Dibuat (UTC)" }, &esc(&m.generated_at)));
    h.push_str(&meta_row(if en { "Organization" } else { "Instansi" }, &esc(&m.organization)));
    h.push_str(&meta_row(if en { "Examiner" } else { "Pemeriksa" }, &esc(&m.examiner)));
    h.push_str(&meta_row(if en { "Case Reference" } else { "Referensi Kasus" }, &esc(&m.case_ref)));
    h.push_str(&meta_row(if en { "Tool Version" } else { "Versi Aplikasi" }, &esc(&format!("{} {}", m.tool, m.app_version))));
    h.push_str(&meta_row(if en { "Evidence Pack" } else { "Paket Bukti" }, &esc(&data.evidence_ref.pack_id)));
    h.push_str(&meta_row("Evidence manifest SHA-256", &esc(&data.evidence_ref.manifest_sha256)));
    h.push_str("</div>");
    if !m.notes.trim().is_empty() {
        h.push_str(&format!("<div class=\"note\"><b>{}</b>: {}</div>", if en { "Notes" } else { "Catatan" }, esc(&m.notes)));
    }
    if !m.redacted_fields.is_empty() {
        h.push_str(&format!(
            "<div class=\"note\"><b>{}</b>: {}</div>",
            if en { "Redacted fields" } else { "Field disensor" },
            esc(&m.redacted_fields.join(", "))
        ));
    }
    for w in &m.warnings {
        h.push_str(&format!("<div class=\"note warn\"><b>!</b> {}</div>", esc(w)));
    }

    // Bagian 1: Ringkasan sistem (dari Evidence Pack)
    h.push_str(&format!("<h2>1. {}</h2>", if en { "System & Evidence Summary" } else { "Ringkasan Sistem & Bukti" }));
    if let Some(hw) = ev.hardware_spec.as_ref() {
        h.push_str("<table><tbody>");
        let row = |k: &str, v: &str| format!("<tr><th style=\"width:220px\">{}</th><td>{}</td></tr>", esc(k), esc(v));
        h.push_str(&row(if en { "Computer" } else { "Komputer" }, &format!("{} {} ({})", hw.manufacturer, hw.model, hw.computer_name)));
        h.push_str(&row(if en { "Operating System" } else { "Sistem Operasi" }, &format!("{} {}", hw.os_name, hw.os_build)));
        h.push_str(&row("CPU", &hw.cpu));
        h.push_str(&row("RAM", &hw.ram_summary));
        h.push_str(&row(if en { "Boot Mode" } else { "Mode Boot" }, &hw.boot_mode));
        h.push_str("</tbody></table>");
    }
    if let Some(s) = ev.system_snapshot.as_ref() {
        h.push_str("<table><tbody>");
        let row = |k: &str, v: &str| format!("<tr><th style=\"width:220px\">{}</th><td>{}</td></tr>", esc(k), esc(v));
        h.push_str(&row("Hostname", &s.hostname));
        h.push_str(&row(if en { "OS Version" } else { "Versi OS" }, &s.os_version));
        h.push_str(&row(if en { "Uptime" } else { "Uptime" }, &fmt_secs(s.uptime_secs)));
        h.push_str(&row(if en { "Processes" } else { "Proses" }, &s.process_count.to_string()));
        h.push_str(&row("CPU / RAM", &format!("{:.0}% / {:.0}%", s.cpu_usage, s.memory_percent)));
        h.push_str("</tbody></table>");
    }
    if let Some(sec) = ev.security_audit.as_ref() {
        h.push_str(&format!(
            "<h3>{} ({} / 100)</h3><table><thead><tr><th>{}</th><th>{}</th><th>{}</th></tr></thead><tbody>",
            if en { "Security Audit" } else { "Audit Keamanan" },
            sec.score,
            if en { "Check" } else { "Pemeriksaan" },
            if en { "Status" } else { "Status" },
            if en { "Detail" } else { "Detail" }
        ));
        for c in &sec.checks {
            let (badge, label) = match c.status.as_str() {
                "ok" => ("b-ok", if en { "OK" } else { "Aman" }),
                "warning" => ("b-warn", if en { "Warning" } else { "Perhatian" }),
                "critical" => ("b-fail", if en { "Critical" } else { "Kritis" }),
                _ => ("b-muted", if en { "Unknown" } else { "Tidak diketahui" }),
            };
            h.push_str(&format!(
                "<tr><td>{}<div style=\"color:#64748b\">{}</div></td><td><span class=\"badge {}\">{}</span></td><td>{}</td></tr>",
                esc(&c.title),
                esc(&c.summary),
                badge,
                esc(label),
                esc(&c.detail)
            ));
        }
        h.push_str("</tbody></table>");
    }

    // Bagian 2: Hardening
    h.push_str(&format!("<h2>2. {}</h2>", if en { "Hardening Checklist" } else { "Hardening Checklist" }));
    match hard {
        Some(r) => {
            h.push_str(&format!(
                "<p><b>{}</b>: {} ({}) &middot; {} OK &middot; {} {} &middot; {} {} &middot; {} {}</p>",
                if en { "Score" } else { "Skor" },
                r.score,
                if r.is_admin { "Admin" } else { if en { "non-admin" } else { "non-admin" } },
                r.counts.ok,
                r.counts.recommend,
                if en { "recommend" } else { "rekomendasi" },
                r.counts.fail,
                if en { "fail" } else { "gagal" },
                r.counts.unknown,
                if en { "unknown" } else { "tidak diketahui" }
            ));
            h.push_str(&format!(
                "<table><thead><tr><th>{}</th><th>{}</th><th>{}</th><th>{}</th><th>{}</th></tr></thead><tbody>",
                if en { "Item" } else { "Item" },
                if en { "Status" } else { "Status" },
                if en { "Current" } else { "Saat Ini" },
                if en { "Recommendation" } else { "Rekomendasi" },
                if en { "Fix" } else { "Perbaikan" }
            ));
            for it in &r.items {
                let fix = match (it.fixable, it.revertible) {
                    (true, true) => if en { "auto (reversible)" } else { "otomatis (reversibel)" },
                    (true, false) => if en { "auto" } else { "otomatis" },
                    _ => "-",
                };
                h.push_str(&format!(
                    "<tr><td><b>{}</b><div class=\"mono\" style=\"color:#64748b\">{}</div></td><td><span class=\"badge {}\">{}</span></td><td>{}</td><td>{}</td><td>{}</td></tr>",
                    esc(&it.title),
                    esc(&it.id),
                    badge_class(&it.status),
                    esc(hardening_status_label(&it.status, en)),
                    esc(&it.current),
                    esc(&it.recommendation),
                    esc(fix)
                ));
            }
            h.push_str("</tbody></table>");
        }
        None => {
            h.push_str(&format!("<div class=\"note\">{}</div>", if en { "Hardening data is not available in this report." } else { "Data hardening tidak tersedia pada laporan ini." }));
        }
    }

    // Bagian 3: Baseline drift
    h.push_str(&format!("<h2>3. {}</h2>", if en { "Baseline & Drift" } else { "Baseline & Perubahan" }));
    match data.baseline.as_ref() {
        Some(b) => {
            h.push_str(&format!(
                "<p><b>{}</b>: {} ({}) &middot; <b>{}</b>: {}{} &middot; <b>{}:</b> +{} / -{} / ~{}</p>",
                if en { "Baseline" } else { "Baseline" },
                esc(&b.baseline_label),
                esc(&b.baseline_created_at),
                if en { "Compared to" } else { "Dibanding" },
                esc(&b.target_label),
                if b.compared_to_current {
                    if en { " (live state)" } else { " (kondisi live)" }
                } else {
                    ""
                },
                if en { "Drift" } else { "Perubahan" },
                b.total_added,
                b.total_removed,
                b.total_changed
            ));
            if b.has_drift {
                h.push_str(&format!("<div class=\"note warn\">{}</div>", if en { "Drift detected between baseline and current state." } else { "Terdeteksi perubahan antara baseline dan kondisi saat ini." }));
            } else {
                h.push_str(&format!("<div class=\"note\">{}</div>", if en { "No drift detected." } else { "Tidak ada perubahan terdeteksi." }));
            }
            for cat in &b.categories {
                if cat.skipped {
                    continue;
                }
                if cat.added.is_empty() && cat.removed.is_empty() && cat.changed.is_empty() {
                    continue;
                }
                h.push_str(&format!(
                    "<h3>{} (+{} / -{} / ~{})</h3><table><thead><tr><th>{}</th><th>{}</th><th>{}</th></tr></thead><tbody>",
                    esc(baseline::category_label(&cat.key, en)),
                    cat.added.len(),
                    cat.removed.len(),
                    cat.changed.len(),
                    if en { "Change" } else { "Perubahan" },
                    if en { "Item" } else { "Item" },
                    if en { "Detail" } else { "Detail" }
                ));
                for a in &cat.added {
                    h.push_str(&format!(
                        "<tr><td><span class=\"badge b-warn\">+</span></td><td>{}</td><td class=\"mono\">{}</td></tr>",
                        esc(&a.summary),
                        esc(&a.key)
                    ));
                }
                for c in &cat.changed {
                    h.push_str(&format!(
                        "<tr><td><span class=\"badge b-warn\">~</span></td><td class=\"mono\">{}</td><td><span class=\"mono\">{}</span> &rarr; <span class=\"mono\">{}</span></td></tr>",
                        esc(&c.summary),
                        esc(&c.before),
                        esc(&c.after)
                    ));
                }
                for r in &cat.removed {
                    h.push_str(&format!(
                        "<tr><td><span class=\"badge b-fail\">-</span></td><td>{}</td><td class=\"mono\">{}</td></tr>",
                        esc(&r.summary),
                        esc(&r.key)
                    ));
                }
                h.push_str("</tbody></table>");
            }
            for w in &b.warnings {
                h.push_str(&format!("<div class=\"note warn\"><b>!</b> {}</div>", esc(w)));
            }
        }
        None => {
            h.push_str(&format!(
                "<div class=\"note\">{}</div>",
                if en {
                    "No baseline snapshot is available yet. Create a baseline in the Baseline & Change tab to enable drift comparison in future reports."
                } else {
                    "Belum ada snapshot baseline. Buat baseline di tab Baseline & Perubahan agar perbandingan drift ikut masuk ke laporan berikutnya."
                }
            ));
        }
    }

    // Bagian 4: Audit Trail
    h.push_str(&format!("<h2>4. {}</h2>", if en { "Audit Trail" } else { "Jejak Audit" }));
    if data.audit_entries.is_empty() {
        h.push_str(&format!("<div class=\"note\">{}</div>", if en { "No audit entries recorded yet." } else { "Belum ada entri audit tercatat." }));
    } else {
        h.push_str(&format!(
            "<table><thead><tr><th>{}</th><th>{}</th><th>{}</th><th>{}</th><th>{}</th><th>{}</th></tr></thead><tbody>",
            if en { "Time (UTC)" } else { "Waktu (UTC)" },
            if en { "Action" } else { "Aksi" },
            if en { "Target" } else { "Target" },
            if en { "Params" } else { "Parameter" },
            if en { "Result" } else { "Hasil" },
            "Elev."
        ));
        for e in &data.audit_entries {
            h.push_str(&format!(
                "<tr><td class=\"mono\">{}</td><td class=\"mono\">{}</td><td>{}</td><td>{}</td><td><span class=\"badge {}\">{}</span></td><td>{}</td></tr>",
                esc(&e.ts),
                esc(&e.action),
                esc(&e.target),
                esc(&e.params_summary),
                badge_class(&e.result),
                esc(&e.result),
                yes_no(en, e.elevated)
            ));
        }
        h.push_str("</tbody></table>");
    }

    // Bagian 5: Evidence Pack
    h.push_str(&format!("<h2>5. {}</h2>", if en { "Evidence Pack Reference" } else { "Referensi Paket Bukti" }));
    h.push_str("<table><tbody>");
    let row = |k: &str, v: &str| format!("<tr><th style=\"width:240px\">{}</th><td class=\"mono\">{}</td></tr>", esc(k), esc(v));
    h.push_str(&row("Pack ID", &data.evidence_ref.pack_id));
    h.push_str(&row(if en { "Directory" } else { "Direktori" }, &data.evidence_ref.directory));
    h.push_str(&row("Manifest SHA-256", &data.evidence_ref.manifest_sha256));
    h.push_str(&row(if en { "Total size" } else { "Total ukuran" }, &format!("{} bytes", data.evidence_ref.total_bytes)));
    let redaction_text = if m.redacted_fields.is_empty() {
        "-".to_string()
    } else {
        m.redacted_fields.join(", ")
    };
    h.push_str(&row(if en { "Redaction" } else { "Sensor" }, &redaction_text));
    h.push_str("</tbody></table>");
    for w in &ev.metadata.collection_warnings {
        h.push_str(&format!("<div class=\"note warn\"><b>!</b> {}</div>", esc(w)));
    }

    h.push_str(&reports::template_footer_html(&tpl));
    h.push_str("<footer>");
    h.push_str(if en {
        "Generated locally by SandiDesk - combine with the evidence pack directory for full chain of custody. Verify manifest.sha256 before distribution."
    } else {
        "Dihasilkan lokal oleh SandiDesk - gabungkan dengan direktori paket bukti untuk rantai custody lengkap. Verifikasi manifest.sha256 sebelum didistribusikan."
    });
    h.push_str("</footer></div></body></html>");
    h
}

// ---------------------------------------------------------------------------
// Generator
// ---------------------------------------------------------------------------

/// Bangun Incident Report gabungan di `%LOCALAPPDATA%\SandiDesk\reports\incident\`.
pub fn generate_incident_report(
    options: evidence::EvidenceOptions,
    state: &Mutex<crate::monitor::MonitorState>,
) -> Result<IncidentReportResult, String> {
    let generated_at = paths::utc_now_rfc3339();
    let mut warnings: Vec<String> = Vec::new();

    // 1) Paket bukti lengkap (reuse generator + redaksi Evidence Pack).
    let evidence_result = evidence::generate_evidence_pack(options.clone(), state)?;
    let evidence_data: evidence::EvidenceData = fs::read_to_string(&evidence_result.data_path)
        .map_err(|e| localized_err("Gagal membaca data paket bukti", "Failed to read evidence pack data", e))
        .and_then(|raw| {
            serde_json::from_str(&raw)
                .map_err(|e| localized_err("Gagal parsing data paket bukti", "Failed to parse evidence pack data", e))
        })?;

    // 2) Baseline drift: baseline terbaru vs kondisi live (opsional).
    let baseline_diff = match baseline::list_baselines().into_iter().next() {
        Some(summary) => match baseline::diff_baseline(&summary.id, None, state) {
            Ok(d) => Some(d),
            Err(e) => {
                warnings.push(format!(
                    "{}: {e}",
                    if crate::i18n::is_en() { "Baseline diff failed" } else { "Diff baseline gagal" }
                ));
                None
            }
        },
        None => None,
    };

    // 3) Entri Audit Trail terbaru.
    let audit_entries = audit_log::recent(AUDIT_SECTION_LIMIT);

    // 4) Hardening diambil dari Evidence Pack (sudah dijalankan saat koleksi).
    let hardening = evidence_data.hardening.clone();

    let root = paths::reports_dir().join("incident");
    fs::create_dir_all(&root).map_err(|e| {
        localized_err("Gagal membuat folder laporan insiden", "Failed to create incident report folder", e)
    })?;
    let report_id = next_report_id(&root, &paths::local_stamp());

    let mut data_warnings = evidence_data.metadata.collection_warnings.clone();
    data_warnings.extend(warnings.clone());

    let metadata = IncidentMetadata {
        report_id: report_id.clone(),
        generated_at: generated_at.clone(),
        tool: "SandiDesk".to_string(),
        app_version: env!("CARGO_PKG_VERSION").to_string(),
        language: if crate::i18n::is_en() { "en" } else { "id" }.to_string(),
        case_ref: paths::one_line(&options.case_ref, 120),
        examiner: paths::one_line(&options.examiner, 120),
        organization: paths::one_line(&options.organization, 160),
        notes: paths::one_line(&options.notes, 1000),
        redacted_fields: evidence_data.metadata.redacted_fields.clone(),
        warnings: data_warnings,
    };

    let data = IncidentReportData {
        schema: INCIDENT_SCHEMA,
        metadata,
        evidence_ref: IncidentEvidenceRef {
            pack_id: evidence_result.pack_id.clone(),
            directory: evidence_result.directory.clone(),
            manifest_sha256: evidence_result.manifest_sha256.clone(),
            total_bytes: evidence_result.total_bytes,
        },
        evidence: evidence_data,
        hardening,
        baseline: baseline_diff,
        audit_entries,
    };

    let en = crate::i18n::is_en();
    let html = render_incident_html(&data, en);
    let json = format!(
        "{}\n",
        serde_json::to_string_pretty(&data)
            .map_err(|e| localized_err("Gagal serialisasi laporan insiden", "Failed to serialize incident report", e))?
    );
    let html_bytes = html.as_bytes();
    let json_bytes = json.as_bytes();

    let mut manifest = IncidentManifest {
        schema: INCIDENT_SCHEMA,
        report_id: report_id.clone(),
        generated_at: generated_at.clone(),
        tool: "SandiDesk".to_string(),
        app_version: env!("CARGO_PKG_VERSION").to_string(),
        case_ref: data.metadata.case_ref.clone(),
        examiner: data.metadata.examiner.clone(),
        organization: data.metadata.organization.clone(),
        redacted_fields: data.metadata.redacted_fields.clone(),
        evidence_pack_id: data.evidence_ref.pack_id.clone(),
        evidence_manifest_sha256: data.evidence_ref.manifest_sha256.clone(),
        files: vec![
            IncidentManifestFile {
                path: "incident.html".to_string(),
                size_bytes: html_bytes.len() as u64,
                sha256: evidence::sha256_hex(html_bytes),
            },
            IncidentManifestFile {
                path: "incident.json".to_string(),
                size_bytes: json_bytes.len() as u64,
                sha256: evidence::sha256_hex(json_bytes),
            },
        ],
    };
    manifest.files.sort_by(|a, b| a.path.cmp(&b.path));
    let manifest_json = format!(
        "{}\n",
        serde_json::to_string_pretty(&manifest)
            .map_err(|e| localized_err("Gagal serialisasi manifest laporan insiden", "Failed to serialize incident manifest", e))?
    );
    let manifest_bytes = manifest_json.as_bytes();
    let manifest_sha256 = evidence::sha256_hex(manifest_bytes);
    let checksum_text = format!("{manifest_sha256}  manifest.json\n");

    let report_dir = root.join(&report_id);
    fs::create_dir(&report_dir).map_err(|e| {
        localized_err("Gagal membuat folder laporan insiden", "Failed to create incident report folder", e)
    })?;

    let write_all = || -> Result<(), String> {
        fs::write(report_dir.join("incident.html"), html_bytes)
            .map_err(|e| localized_err("Gagal menulis incident.html", "Failed to write incident.html", e))?;
        fs::write(report_dir.join("incident.json"), json_bytes)
            .map_err(|e| localized_err("Gagal menulis incident.json", "Failed to write incident.json", e))?;
        fs::write(report_dir.join("manifest.json"), manifest_bytes)
            .map_err(|e| localized_err("Gagal menulis manifest.json", "Failed to write manifest.json", e))?;
        fs::write(report_dir.join("manifest.sha256"), checksum_text.as_bytes())
            .map_err(|e| localized_err("Gagal menulis manifest.sha256", "Failed to write manifest.sha256", e))?;
        Ok(())
    };
    if let Err(e) = write_all() {
        let _ = fs::remove_dir_all(&report_dir);
        return Err(e);
    }

    let total_bytes = html_bytes.len() as u64
        + json_bytes.len() as u64
        + manifest_bytes.len() as u64
        + checksum_text.len() as u64;

    let hardening_score = data.hardening.as_ref().map(|h| h.score);
    let security_score = data.evidence.security_audit.as_ref().map(|s| s.score);
    let baseline_id = data.baseline.as_ref().map(|b| b.baseline_id.clone());
    let baseline_has_drift = data.baseline.as_ref().map(|b| b.has_drift).unwrap_or(false);
    let baseline_total_changes = data
        .baseline
        .as_ref()
        .map(|b| b.total_added + b.total_removed + b.total_changed)
        .unwrap_or(0);
    let audit_count = data.audit_entries.len();
    let redacted_fields = data.metadata.redacted_fields.clone();
    let all_warnings = data.metadata.warnings.clone();

    Ok(IncidentReportResult {
        report_id,
        directory: report_dir.to_string_lossy().into_owned(),
        html_path: report_dir.join("incident.html").to_string_lossy().into_owned(),
        json_path: report_dir.join("incident.json").to_string_lossy().into_owned(),
        manifest_path: report_dir.join("manifest.json").to_string_lossy().into_owned(),
        checksum_path: report_dir.join("manifest.sha256").to_string_lossy().into_owned(),
        manifest_sha256,
        total_bytes,
        evidence_pack_id: data.evidence_ref.pack_id,
        evidence_directory: data.evidence_ref.directory,
        hardening_score,
        security_score,
        baseline_id,
        baseline_has_drift,
        baseline_total_changes,
        audit_count,
        redacted_fields,
        warnings: all_warnings,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    fn empty_report() -> IncidentReportData {
        IncidentReportData {
            schema: INCIDENT_SCHEMA,
            metadata: IncidentMetadata {
                report_id: "IR-TEST".to_string(),
                generated_at: "2026-01-01T00:00:00Z".to_string(),
                tool: "SandiDesk".to_string(),
                app_version: "test".to_string(),
                language: "id".to_string(),
                case_ref: "<script>alert(1)</script>".to_string(),
                examiner: "Tester".to_string(),
                organization: "Unit <Uji>".to_string(),
                notes: String::new(),
                redacted_fields: vec!["hostname".to_string()],
                warnings: vec!["warn <x>".to_string()],
            },
            evidence_ref: IncidentEvidenceRef {
                pack_id: "EP-TEST".to_string(),
                directory: "C:\\temp\\EP-TEST".to_string(),
                manifest_sha256: "abc123".to_string(),
                total_bytes: 10,
            },
            evidence: evidence::EvidenceData::default(),
            hardening: None,
            baseline: None,
            audit_entries: Vec::new(),
        }
    }

    #[test]
    fn renders_incident_html_with_escaping_and_sections() {
        let html = render_incident_html(&empty_report(), false);
        assert!(html.contains("Laporan Insiden Gabungan"));
        assert!(html.contains("IR-TEST"));
        assert!(html.contains("EP-TEST"));
        assert!(html.contains("&lt;script&gt;alert(1)&lt;/script&gt;"));
        assert!(!html.contains("<script>alert(1)</script>"));
        assert!(html.contains("Unit &lt;Uji&gt;"));
        assert!(html.contains("warn &lt;x&gt;"));
        assert!(html.contains("Hardening Checklist"));
        assert!(html.contains("Jejak Audit"));
        assert!(html.contains("Referensi Paket Bukti"));
        assert!(html.contains("@media print"));
    }

    #[test]
    fn renders_english_variant() {
        let html = render_incident_html(&empty_report(), true);
        assert!(html.contains("Combined Incident Report"));
        assert!(html.contains("System & Evidence Summary"));
        assert!(html.contains("No baseline snapshot is available yet"));
    }

    #[test]
    fn generates_unique_report_ids() {
        let dir = std::env::temp_dir().join(format!("sandidesk-incident-id-{}", std::process::id()));
        let _ = fs::remove_dir_all(&dir);
        fs::create_dir_all(&dir).unwrap();
        assert_eq!(next_report_id(&dir, "20260101-000000"), "IR-20260101-000000");
        fs::create_dir_all(dir.join("IR-20260101-000000")).unwrap();
        assert_eq!(next_report_id(&dir, "20260101-000000"), "IR-20260101-000000-2");
        let _ = fs::remove_dir_all(&dir);
    }
}
