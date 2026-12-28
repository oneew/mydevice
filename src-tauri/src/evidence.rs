//! F1 - Evidence Pack.
//! Menghasilkan folder paket bukti di `%LOCALAPPDATA%\SandiDesk\evidence\EP-YYYYMMDD-HHMMSS\`:
//! `report.html`, `data.json`, `manifest.json`, `manifest.sha256`.
//! Semua data dikumpulkan lokal; tidak ada upload/telemetry. Redaksi diterapkan SEBELUM ditulis.

use crate::audit_log::{self, AuditEntry};
use crate::baseline::{self, BaselineSummary};
use crate::hardening::{self, HardeningReport};
use crate::models::{
    FirewallRuleItem, HardwareSpec, HostsReport, InstalledApp, NetworkConnection,
    NetworkDiagnostics, PowerPlanInfo, PrivacyTweakItem, ScheduledTaskItem, SecurityAuditReport,
    StartupItem, SystemSnapshot,
};
use crate::paths;
use crate::{monitor, network_shield, security, storage, tools, MonitorState};
use serde::{Deserialize, Serialize};
use serde_json::Value;
use sha2::{Digest, Sha256};
use std::fs;
use std::path::Path;
use std::sync::Mutex;

pub const EVIDENCE_SCHEMA: u32 = 1;

#[derive(Debug, Clone, Serialize, Deserialize, Default, PartialEq, Eq)]
#[serde(rename_all = "camelCase", default)]
pub struct RedactionOptions {
    pub hostname: bool,
    pub username: bool,
    pub serial: bool,
    pub ip_mac: bool,
}

impl RedactionOptions {
    pub(crate) fn labels(&self) -> Vec<String> {
        let mut out = Vec::new();
        if self.hostname {
            out.push("hostname".to_string());
        }
        if self.username {
            out.push("username".to_string());
        }
        if self.serial {
            out.push("serial".to_string());
        }
        if self.ip_mac {
            out.push("ipMac".to_string());
        }
        out
    }
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase", default)]
pub struct EvidenceOptions {
    pub case_ref: String,
    pub examiner: String,
    pub organization: String,
    pub notes: String,
    pub redact: RedactionOptions,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct EvidenceMetadata {
    pub pack_id: String,
    pub generated_at: String,
    pub tool: String,
    pub app_version: String,
    pub language: String,
    pub case_ref: String,
    pub examiner: String,
    pub organization: String,
    pub notes: String,
    pub redaction: RedactionOptions,
    pub redacted_fields: Vec<String>,
    pub collection_warnings: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct EvidenceData {
    pub schema: u32,
    pub metadata: EvidenceMetadata,
    pub system_snapshot: Option<SystemSnapshot>,
    pub hardware_spec: Option<HardwareSpec>,
    pub security_audit: Option<SecurityAuditReport>,
    #[serde(default)]
    pub hardening: Option<HardeningReport>,
    pub startup_items: Vec<StartupItem>,
    pub scheduled_tasks: Vec<ScheduledTaskItem>,
    pub network_connections: Vec<NetworkConnection>,
    pub network_diagnostics: Option<NetworkDiagnostics>,
    pub firewall_blocks: Vec<FirewallRuleItem>,
    pub installed_apps: Vec<InstalledApp>,
    pub privacy_tweaks: Vec<PrivacyTweakItem>,
    pub power_plans: Vec<PowerPlanInfo>,
    pub hosts: Option<HostsReport>,
    pub baselines: Vec<BaselineSummary>,
    pub recent_audit: Vec<AuditEntry>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ManifestFile {
    pub path: String,
    pub size_bytes: u64,
    pub sha256: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct EvidenceManifest {
    pub schema: u32,
    pub pack_id: String,
    pub generated_at: String,
    pub tool: String,
    pub app_version: String,
    pub case_ref: String,
    pub examiner: String,
    pub organization: String,
    pub redaction: RedactionOptions,
    pub redacted_fields: Vec<String>,
    pub files: Vec<ManifestFile>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct EvidencePackResult {
    pub pack_id: String,
    pub directory: String,
    pub report_path: String,
    pub data_path: String,
    pub manifest_path: String,
    pub checksum_path: String,
    pub manifest_sha256: String,
    pub total_bytes: u64,
    pub redacted_fields: Vec<String>,
    pub warnings: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct EvidencePackSummary {
    pub pack_id: String,
    pub generated_at: String,
    pub case_ref: String,
    pub examiner: String,
    pub organization: String,
    pub directory: String,
    pub manifest_sha256: String,
    pub size_bytes: u64,
    pub redacted_fields: Vec<String>,
}

#[derive(Debug, Clone, Default)]
struct Collected {
    snapshot: Option<SystemSnapshot>,
    hardware: Option<HardwareSpec>,
    security_audit: Option<SecurityAuditReport>,
    hardening: Option<HardeningReport>,
    startup_items: Vec<StartupItem>,
    scheduled_tasks: Vec<ScheduledTaskItem>,
    network_connections: Vec<NetworkConnection>,
    network_diagnostics: Option<NetworkDiagnostics>,
    firewall_blocks: Vec<FirewallRuleItem>,
    installed_apps: Vec<InstalledApp>,
    privacy_tweaks: Vec<PrivacyTweakItem>,
    power_plans: Vec<PowerPlanInfo>,
    hosts: Option<HostsReport>,
    baselines: Vec<BaselineSummary>,
    recent_audit: Vec<AuditEntry>,
}

pub(crate) fn sha256_hex(data: &[u8]) -> String {
    hex::encode(Sha256::digest(data))
}

fn localized_err(id: &str, en: &str, detail: impl std::fmt::Display) -> String {
    if crate::i18n::is_en() {
        format!("{en}: {detail}")
    } else {
        format!("{id}: {detail}")
    }
}

// ---------------------------------------------------------------------------
// Redaksi
// ---------------------------------------------------------------------------

/// Ganti semua kemunculan `needle` (case-insensitive untuk ASCII) dengan `replacement`.
pub fn replace_ci(haystack: &str, needle: &str, replacement: &str) -> String {
    if needle.is_empty() {
        return haystack.to_string();
    }
    if !needle.is_ascii() {
        return haystack.replace(needle, replacement);
    }
    let hay_lower = haystack.to_ascii_lowercase();
    let needle_lower = needle.to_ascii_lowercase();
    let mut out = String::with_capacity(haystack.len());
    let mut last = 0usize;
    while let Some(pos) = hay_lower[last..].find(&needle_lower) {
        let start = last + pos;
        out.push_str(&haystack[last..start]);
        out.push_str(replacement);
        last = start + needle_lower.len();
    }
    out.push_str(&haystack[last..]);
    out
}

/// Ganti username hanya ketika muncul sebagai segmen path (`\user` / `/user`) atau seluruh string.
/// Dengan begitu kata umum seperti "Administrator" di prosa tidak ikut terhapus.
pub fn redact_user_token(s: &str, username: &str, replacement: &str) -> String {
    let username = username.trim();
    if username.is_empty() {
        return s.to_string();
    }
    if !username.is_ascii() {
        return s
            .replace(&format!("\\{username}"), &format!("\\{replacement}"))
            .replace(&format!("/{username}"), &format!("/{replacement}"));
    }
    let hay_lower = s.to_ascii_lowercase();
    let needle_lower = username.to_ascii_lowercase();
    let mut out = String::with_capacity(s.len());
    let mut last = 0usize;
    while let Some(pos) = hay_lower[last..].find(&needle_lower) {
        let start = last + pos;
        let end = start + needle_lower.len();
        let prev = s[..start].chars().next_back();
        let is_full = start == 0 && end == s.len();
        let is_path_segment = matches!(prev, Some('\\') | Some('/'));
        if is_full || is_path_segment {
            out.push_str(&s[last..start]);
            out.push_str(replacement);
            last = end;
        } else {
            let ch_len = s[start..].chars().next().map(|c| c.len_utf8()).unwrap_or(1);
            out.push_str(&s[last..start + ch_len]);
            last = start + ch_len;
        }
    }
    out.push_str(&s[last..]);
    out
}

fn is_hex(c: char) -> bool {
    c.is_ascii_hexdigit()
}

fn match_mac_at(chars: &[char], i: usize) -> Option<usize> {
    if i + 2 >= chars.len() || !is_hex(chars[i]) || !is_hex(chars[i + 1]) {
        return None;
    }
    let sep = chars[i + 2];
    if sep != ':' && sep != '-' {
        return None;
    }
    let mut j = i;
    for group in 0..6 {
        if j + 1 >= chars.len() || !is_hex(chars[j]) || !is_hex(chars[j + 1]) {
            return None;
        }
        j += 2;
        if group < 5 {
            if j >= chars.len() || chars[j] != sep {
                return None;
            }
            j += 1;
        }
    }
    if j < chars.len() && is_hex(chars[j]) {
        return None;
    }
    Some(j)
}

fn match_ipv4_at(chars: &[char], i: usize) -> Option<usize> {
    let mut j = i;
    for octet in 0..4 {
        let mut digits = 0usize;
        let mut val: u32 = 0;
        while j < chars.len() && chars[j].is_ascii_digit() && digits < 3 {
            val = val * 10 + (chars[j] as u32 - '0' as u32);
            digits += 1;
            j += 1;
        }
        if digits == 0 || val > 255 {
            return None;
        }
        if octet < 3 {
            if j >= chars.len() || chars[j] != '.' {
                return None;
            }
            j += 1;
        }
    }
    if j < chars.len() && (chars[j].is_ascii_digit() || chars[j] == '.') {
        return None;
    }
    Some(j)
}

/// Samarkan token IPv4 (contoh `192.168.1.10`) dan MAC (`AA:BB:CC:DD:EE:FF`) pada teks bebas.
pub fn mask_ip_mac_tokens(s: &str) -> String {
    let chars: Vec<char> = s.chars().collect();
    let mut out = String::with_capacity(s.len());
    let mut i = 0usize;
    while i < chars.len() {
        let prev = if i > 0 { Some(chars[i - 1]) } else { None };
        if prev.map(|c| !is_hex(c)).unwrap_or(true) {
            if let Some(end) = match_mac_at(&chars, i) {
                out.push_str("[REDACTED-MAC]");
                i = end;
                continue;
            }
        }
        if prev.map(|c| !(c.is_ascii_alphanumeric() || c == '.' || c == '_')).unwrap_or(true) {
            if let Some(end) = match_ipv4_at(&chars, i) {
                out.push_str("[REDACTED-IP]");
                i = end;
                continue;
            }
        }
        out.push(chars[i]);
        i += 1;
    }
    out
}

fn redact_json_strings(value: &mut Value, f: &dyn Fn(&str) -> String) {
    match value {
        Value::String(s) => {
            let replaced = f(s);
            if replaced != *s {
                *s = replaced;
            }
        }
        Value::Array(arr) => {
            for item in arr {
                redact_json_strings(item, f);
            }
        }
        Value::Object(map) => {
            for (_, v) in map.iter_mut() {
                redact_json_strings(v, f);
            }
        }
        _ => {}
    }
}

fn redact_collected(
    mut c: Collected,
    options: &EvidenceOptions,
    pack_id: &str,
    generated_at: &str,
    collection_warnings: Vec<String>,
) -> EvidenceData {
    let redact = options.redact.clone();
    let host_raw = c
        .snapshot
        .as_ref()
        .map(|s| s.hostname.trim().to_string())
        .filter(|s| !s.is_empty())
        .or_else(|| {
            c.hardware
                .as_ref()
                .map(|h| h.computer_name.trim().to_string())
                .filter(|s| !s.is_empty())
        })
        .unwrap_or_else(|| std::env::var("COMPUTERNAME").unwrap_or_default());
    let user_raw = c
        .snapshot
        .as_ref()
        .map(|s| s.username.trim().to_string())
        .filter(|s| !s.is_empty())
        .unwrap_or_else(|| std::env::var("USERNAME").unwrap_or_default());
    let serial_raw = c
        .hardware
        .as_ref()
        .map(|h| h.serial_number.trim().to_string())
        .unwrap_or_default();

    if redact.hostname {
        if let Some(s) = c.snapshot.as_mut() {
            if !s.hostname.trim().is_empty() {
                s.hostname = "[REDACTED-HOST]".to_string();
            }
        }
        if let Some(h) = c.hardware.as_mut() {
            if !h.computer_name.trim().is_empty() {
                h.computer_name = "[REDACTED-HOST]".to_string();
            }
        }
    }
    if redact.username {
        if let Some(s) = c.snapshot.as_mut() {
            if !s.username.trim().is_empty() {
                s.username = "[REDACTED-USER]".to_string();
            }
        }
    }
    if redact.serial {
        if let Some(h) = c.hardware.as_mut() {
            if !h.serial_number.trim().is_empty() {
                h.serial_number = "[REDACTED-SERIAL]".to_string();
            }
        }
    }
    if redact.ip_mac {
        if let Some(h) = c.hardware.as_mut() {
            h.ipv4_addresses = h
                .ipv4_addresses
                .iter()
                .map(|_| "[REDACTED-IP]".to_string())
                .collect();
            h.mac_addresses = h
                .mac_addresses
                .iter()
                .map(|_| "[REDACTED-MAC]".to_string())
                .collect();
        }
        for conn in c.network_connections.iter_mut() {
            if !conn.local_address.trim().is_empty() {
                conn.local_address = "[REDACTED-IP]".to_string();
            }
            if !conn.remote_address.trim().is_empty() {
                conn.remote_address = "[REDACTED-IP]".to_string();
            }
        }
        if let Some(d) = c.network_diagnostics.as_mut() {
            if !d.gateway.trim().is_empty() {
                d.gateway = "[REDACTED-IP]".to_string();
            }
            d.dns_servers = d
                .dns_servers
                .iter()
                .map(|_| "[REDACTED-IP]".to_string())
                .collect();
        }
    }

    let redacted_fields = redact.labels();
    let metadata = EvidenceMetadata {
        pack_id: pack_id.to_string(),
        generated_at: generated_at.to_string(),
        tool: "SandiDesk".to_string(),
        app_version: env!("CARGO_PKG_VERSION").to_string(),
        language: if crate::i18n::is_en() { "en" } else { "id" }.to_string(),
        case_ref: paths::one_line(&options.case_ref, 120),
        examiner: paths::one_line(&options.examiner, 120),
        organization: paths::one_line(&options.organization, 160),
        notes: paths::one_line(&options.notes, 1000),
        redaction: redact.clone(),
        redacted_fields,
        collection_warnings,
    };

    let data = EvidenceData {
        schema: EVIDENCE_SCHEMA,
        metadata,
        system_snapshot: c.snapshot,
        hardware_spec: c.hardware,
        security_audit: c.security_audit,
        hardening: c.hardening,
        startup_items: c.startup_items,
        scheduled_tasks: c.scheduled_tasks,
        network_connections: c.network_connections,
        network_diagnostics: c.network_diagnostics,
        firewall_blocks: c.firewall_blocks,
        installed_apps: c.installed_apps,
        privacy_tweaks: c.privacy_tweaks,
        power_plans: c.power_plans,
        hosts: c.hosts,
        baselines: c.baselines,
        recent_audit: c.recent_audit,
    };

    // Redaksi string rekursif untuk sisa kemunculan hostname/username/serial/IP/MAC di field bebas.
    let host_clean = host_raw.trim().to_string();
    let user_clean = user_raw.trim().to_string();
    let serial_clean = serial_raw.trim().to_string();
    let mut value = serde_json::to_value(&data).unwrap_or(Value::Null);
    let original = value.clone();
    {
        let f = |s: &str| -> String {
            let mut out = s.to_string();
            if redact.hostname && host_clean.len() >= 3 {
                out = replace_ci(&out, &host_clean, "[REDACTED-HOST]");
            }
            if redact.username && !user_clean.is_empty() {
                out = redact_user_token(&out, &user_clean, "[REDACTED-USER]");
            }
            if redact.serial && serial_clean.len() >= 4 {
                out = replace_ci(&out, &serial_clean, "[REDACTED-SERIAL]");
            }
            if redact.ip_mac {
                out = mask_ip_mac_tokens(&out);
            }
            out
        };
        redact_json_strings(&mut value, &f);
    }
    if value != original {
        if let Ok(redacted) = serde_json::from_value::<EvidenceData>(value) {
            return redacted;
        }
    }
    data
}

// ---------------------------------------------------------------------------
// Koleksi data (error-tolerant: kegagalan satu sumber masuk warnings)
// ---------------------------------------------------------------------------

fn collect_raw(state: &Mutex<MonitorState>) -> (Collected, Vec<String>) {
    let mut c = Collected::default();
    let mut warnings: Vec<String> = Vec::new();

    match monitor::capture_snapshot(state) {
        Ok(s) => c.snapshot = Some(s),
        Err(e) => warnings.push(format!("systemSnapshot: {e}")),
    }
    match tools::get_hardware_spec() {
        Ok(h) => c.hardware = Some(h),
        Err(e) => warnings.push(format!("hardwareSpec: {e}")),
    }
    let audit = security::run_security_audit();
    c.security_audit = Some(audit);
    c.hardening = Some(hardening::run_hardening_checklist());
    c.startup_items = security::list_startup_items();
    match security::list_scheduled_tasks() {
        Ok(v) => c.scheduled_tasks = v,
        Err(e) => warnings.push(format!("scheduledTasks: {e}")),
    }
    match security::list_network_connections(state) {
        Ok(mut v) => {
            crate::ioc::annotate_connections(&mut v);
            c.network_connections = v;
        }
        Err(e) => warnings.push(format!("networkConnections: {e}")),
    }
    c.network_diagnostics = Some(security::get_network_diagnostics());
    match security::list_firewall_blocks() {
        Ok(v) => c.firewall_blocks = v,
        Err(e) => warnings.push(format!("firewallBlocks: {e}")),
    }
    c.installed_apps = storage::list_installed_apps();
    c.privacy_tweaks = tools::get_privacy_tweaks();
    match tools::get_power_plans() {
        Ok(v) => c.power_plans = v,
        Err(e) => warnings.push(format!("powerPlans: {e}")),
    }
    match network_shield::inspect_hosts_file() {
        Ok(v) => c.hosts = Some(v),
        Err(e) => warnings.push(format!("hostsFile: {e}")),
    }
    c.baselines = baseline::list_baselines();
    c.recent_audit = audit_log::recent(80);

    (c, warnings)
}

// ---------------------------------------------------------------------------
// Render HTML
// ---------------------------------------------------------------------------

fn tr<'a>(en: bool, id: &'a str, eng: &'a str) -> &'a str {
    if en {
        eng
    } else {
        id
    }
}

fn fmt_bytes(bytes: u64) -> String {
    const UNITS: [&str; 5] = ["B", "KB", "MB", "GB", "TB"];
    let mut value = bytes as f64;
    let mut idx = 0usize;
    while value >= 1024.0 && idx < UNITS.len() - 1 {
        value /= 1024.0;
        idx += 1;
    }
    if idx == 0 {
        format!("{bytes} B")
    } else {
        format!("{value:.1} {}", UNITS[idx])
    }
}

fn fmt_duration(secs: u64) -> String {
    let d = secs / 86_400;
    let h = (secs % 86_400) / 3_600;
    let m = (secs % 3_600) / 60;
    format!("{d}h {h}j {m}m")
}

fn yes_no(en: bool, b: bool) -> &'static str {
    match (b, en) {
        (true, false) => "Ya",
        (true, true) => "Yes",
        (false, false) => "Tidak",
        (false, true) => "No",
    }
}

fn header_label(en: bool, id: &str) -> &str {
    if !en {
        return id;
    }
    match id {
        "Nama" => "Name",
        "Lokasi" => "Location",
        "Dampak" => "Impact",
        "Protokol" => "Protocol",
        "Lokal" => "Local",
        "Proses" => "Process",
        "Arah" => "Direction",
        "Aktif" => "Enabled",
        "Tanggal Install" => "Install Date",
        "Ukuran" => "Size",
        "Deskripsi" => "Description",
        "Kategori" => "Category",
        "Pemeriksaan" => "Check",
        "Kondisi" => "Current",
        "Rekomendasi" => "Recommendation",
        "Watchlist" => "Watchlist",
        "Baris" => "Line",
        "Alasan" => "Reason",
        "Dibuat" => "Created",
        "Gagal" => "Failed",
        "Waktu (UTC)" => "Time (UTC)",
        "Aksi" => "Action",
        "Hasil" => "Result",
        other => other,
    }
}

fn html_table(en: bool, headers: &[&str], rows: &[Vec<String>], mono_cols: &[usize]) -> String {
    let esc = paths::escape_html;
    let mut t = String::from("<table><thead><tr>");
    for h in headers {
        t.push_str(&format!("<th>{}</th>", esc(header_label(en, h))));
    }
    t.push_str("</tr></thead><tbody>");
    for row in rows {
        t.push_str("<tr>");
        for (i, cell) in row.iter().enumerate() {
            let cls = if mono_cols.contains(&i) { " class=\"mono\"" } else { "" };
            let val = if cell.trim().is_empty() { "—" } else { cell.as_str() };
            t.push_str(&format!("<td{cls}>{}</td>", esc(val)));
        }
        t.push_str("</tr>");
    }
    t.push_str("</tbody></table>");
    t
}

fn kv_table(en: bool, rows: &[(String, String)]) -> String {
    let esc = paths::escape_html;
    let mut t = String::from("<table class=\"kv\"><tbody>");
    for (k, v) in rows {
        let val = if v.trim().is_empty() { "—" } else { v.as_str() };
        t.push_str(&format!(
            "<tr><th>{}</th><td>{}</td></tr>",
            esc(tr(en, k, k)),
            esc(val)
        ));
    }
    t.push_str("</tbody></table>");
    t
}

fn empty_note(en: bool) -> String {
    format!(
        "<p class=\"muted\">{}</p>",
        tr(en, "Tidak ada data.", "No data.")
    )
}

fn cap_note(en: bool, shown: usize, total: usize) -> String {
    if total > shown {
        format!(
            "<p class=\"muted\">{}</p>",
            paths::escape_html(&if en {
                format!("Showing {shown} of {total} rows. Full data is in data.json.")
            } else {
                format!("Menampilkan {shown} dari {total} baris. Data lengkap ada di data.json.")
            })
        )
    } else {
        String::new()
    }
}

pub fn render_report_html(data: &EvidenceData, en: bool) -> String {
    let esc = |s: &str| paths::escape_html(s);
    let m = &data.metadata;
    let mut h = String::new();
    h.push_str("<!DOCTYPE html><html lang=\"");
    h.push_str(if en { "en" } else { "id" });
    h.push_str("\"><head><meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width, initial-scale=1\">");
    h.push_str("<title>SandiDesk — Evidence Pack ");
    h.push_str(&esc(&m.pack_id));
    h.push_str("</title><style>");
    h.push_str(concat!(
        "*{box-sizing:border-box}",
        "body{margin:0;background:#f8fafc;color:#0f172a;font:12.5px/1.5 'Segoe UI',system-ui,sans-serif}",
        ".page{max-width:1080px;margin:0 auto;padding:26px 32px 44px}",
        "header{border-bottom:2px solid #0f172a;padding-bottom:12px;margin-bottom:14px}",
        ".kicker{font:700 10px/1 monospace;letter-spacing:.12em;color:#1d4ed8;margin-bottom:6px}",
        "header h1{font-size:22px;margin:0 0 4px;letter-spacing:-.01em}",
        "header p{margin:0;color:#475569;font-size:12px}",
        ".meta{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));border:1px solid #cbd5e1;background:#fff;margin:14px 0}",
        ".meta div{padding:7px 11px;border-bottom:1px solid #e2e8f0}",
        ".meta span{display:block;font-size:9.5px;text-transform:uppercase;letter-spacing:.06em;color:#64748b}",
        ".meta .wide{grid-column:1/-1}",
        ".notice{border:1px solid #cbd5e1;background:#fff;padding:9px 12px;margin:10px 0;font-size:12px}",
        ".notice.warn{border-color:#fcd34d;background:#fffbeb}",
        ".notice.redact{border-color:#93c5fd;background:#eff6ff}",
        ".notice ul{margin:4px 0 0;padding-left:18px}",
        ".cards{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px;margin:14px 0 18px}",
        ".card{border:1px solid #cbd5e1;background:#fff;padding:8px 10px;min-height:56px}",
        ".card span{display:block;font-size:9.5px;text-transform:uppercase;letter-spacing:.06em;color:#64748b}",
        ".card b{display:block;font-size:18px;line-height:1.2;margin-top:2px;font-weight:700}",
        ".card small{color:#64748b;font-size:10.5px}",
        "section{margin:20px 0}",
        "h2{font-size:14px;margin:0 0 8px;padding-bottom:4px;border-bottom:1px solid #cbd5e1}",
        "h3{font-size:11px;text-transform:uppercase;letter-spacing:.06em;color:#475569;margin:12px 0 5px}",
        "table{width:100%;border-collapse:collapse;background:#fff;border:1px solid #cbd5e1;margin:4px 0 8px}",
        "th,td{text-align:left;vertical-align:top;padding:5px 8px;border-bottom:1px solid #e2e8f0;word-break:break-word}",
        "th{font-size:10px;text-transform:uppercase;letter-spacing:.05em;color:#475569;background:#f1f5f9}",
        "table.kv th{width:190px;text-transform:none;letter-spacing:0;font-size:11.5px;background:#f8fafc}",
        "td.mono,.mono{font-family:Consolas,'Cascadia Mono',monospace;font-size:11px}",
        ".muted{color:#64748b;font-size:11.5px;margin:2px 0 8px}",
        ".st{display:inline-block;font:700 10px/1.4 monospace;padding:1px 6px;border:1px solid #cbd5e1;text-transform:uppercase}",
        ".st-ok{color:#15803d;border-color:#86efac;background:#f0fdf4}",
        ".st-warning{color:#b45309;border-color:#fcd34d;background:#fffbeb}",
        ".st-critical{color:#b91c1c;border-color:#fca5a5;background:#fef2f2}",
        ".st-unknown{color:#475569;background:#f8fafc}",
        "details{margin:6px 0}summary{cursor:pointer;font-weight:600;font-size:12px;padding:4px 0}",
        "ol.verify{margin:4px 0;padding-left:20px}ol.verify li{margin:3px 0}",
        "code{font-family:Consolas,'Cascadia Mono',monospace;font-size:11px;background:#f1f5f9;padding:1px 4px;border:1px solid #e2e8f0}",
        "footer{margin-top:26px;padding-top:10px;border-top:1px solid #cbd5e1;color:#64748b;font-size:11px}",
        "@media print{body{background:#fff}.page{max-width:none;padding:0}.card,section,table{break-inside:avoid-page}}",
        "@page{margin:14mm}",
    ));
    h.push_str(crate::reports::TEMPLATE_CSS);
    h.push_str("</style></head><body><div class=\"page\">");
    let report_tpl = crate::reports::load_template();
    h.push_str(&crate::reports::template_header_html(&report_tpl, en));

    // Header
    h.push_str("<header><div class=\"kicker\">SANDIDESK · EVIDENCE PACK</div><h1>");
    h.push_str(tr(en, "Paket Bukti Pemeriksaan", "Examination Evidence Pack"));
    h.push_str("</h1><p>");
    h.push_str(tr(
        en,
        "Dokumen bukti teknis kondisi host — dibuat lokal, offline, tanpa telemetry.",
        "Technical evidence of host state — generated locally, offline, no telemetry.",
    ));
    h.push_str("</p></header>");

    // Metadata
    h.push_str("<div class=\"meta\">");
    let meta_cell = |label: &str, value: &str| {
        format!("<div><span>{}</span>{}</div>", esc(label), esc(value))
    };
    h.push_str(&meta_cell("Pack ID", &m.pack_id));
    h.push_str(&meta_cell(tr(en, "Waktu pembuatan (UTC)", "Generated (UTC)"), &m.generated_at));
    h.push_str(&meta_cell(tr(en, "Alat / versi", "Tool / version"), &format!("{} v{}", m.tool, m.app_version)));
    h.push_str(&meta_cell(tr(en, "Bahasa laporan", "Report language"), if m.language == "en" { "English" } else { "Bahasa Indonesia" }));
    h.push_str(&meta_cell(tr(en, "Referensi kasus", "Case reference"), &m.case_ref));
    h.push_str(&meta_cell(tr(en, "Pemeriksa", "Examiner"), &m.examiner));
    h.push_str(&meta_cell(tr(en, "Instansi / unit", "Organization / unit"), &m.organization));
    let redaction_summary = if m.redacted_fields.is_empty() {
        tr(en, "Tidak ada", "None").to_string()
    } else {
        m.redacted_fields.join(", ")
    };
    h.push_str(&meta_cell(tr(en, "Redaksi", "Redaction"), &redaction_summary));
    if !m.notes.trim().is_empty() {
        h.push_str(&format!(
            "<div class=\"wide\"><span>{}</span>{}</div>",
            esc(tr(en, "Catatan pemeriksa", "Examiner notes")),
            esc(&m.notes)
        ));
    } else {
        h.push_str(&format!(
            "<div class=\"wide\"><span>{}</span>—</div>",
            esc(tr(en, "Catatan pemeriksa", "Examiner notes"))
        ));
    }
    h.push_str("</div>");

    // Redaction / warnings
    if m.redacted_fields.is_empty() {
        h.push_str("<div class=\"notice warn\"><strong>");
        h.push_str(tr(en, "Tanpa redaksi.", "No redaction applied."));
        h.push_str("</strong> ");
        h.push_str(tr(
            en,
            "Dokumen ini memuat hostname, username, nomor seri, dan alamat IP/MAC apa adanya. Periksa kembali sebelum dibagikan.",
            "This document contains hostname, username, serial number, and IP/MAC addresses as-is. Review before sharing.",
        ));
        h.push_str("</div>");
    } else {
        h.push_str("<div class=\"notice redact\"><strong>");
        h.push_str(tr(en, "Redaksi diterapkan sebelum paket ditulis:", "Redaction applied before writing the pack:"));
        h.push_str("</strong> ");
        h.push_str(&esc(&m.redacted_fields.join(", ")));
        h.push_str(". ");
        h.push_str(tr(
            en,
            "Field bertanda [REDACTED-...] tidak memuat nilai asli.",
            "Fields marked [REDACTED-...] do not contain original values.",
        ));
        h.push_str("</div>");
    }
    if !m.collection_warnings.is_empty() {
        h.push_str("<div class=\"notice warn\"><strong>");
        h.push_str(tr(en, "Peringatan pengumpulan data:", "Collection warnings:"));
        h.push_str("</strong><ul>");
        for w in &m.collection_warnings {
            h.push_str(&format!("<li>{}</li>", esc(w)));
        }
        h.push_str("</ul></div>");
    }

    // Summary cards
    let audit = data.security_audit.as_ref();
    let score = audit.map(|a| a.score).unwrap_or(0);
    let count_status = |s: &str| -> usize {
        audit
            .map(|a| a.checks.iter().filter(|c| c.status == s).count())
            .unwrap_or(0)
    };
    let hardened = data.privacy_tweaks.iter().filter(|p| p.is_hardened).count();
    let listening = data
        .network_connections
        .iter()
        .filter(|c| {
            c.state.to_ascii_uppercase().contains("LISTEN")
                || c.protocol.to_ascii_uppercase().starts_with("UDP")
        })
        .count();
    h.push_str("<div class=\"cards\">");
    let mut card = |label: &str, value: String, sub: String| {
        h.push_str(&format!(
            "<div class=\"card\"><span>{}</span><b>{}</b><small>{}</small></div>",
            esc(label),
            esc(&value),
            esc(&sub)
        ));
    };
    card(
        tr(en, "Skor audit keamanan", "Security audit score"),
        format!("{score}/100"),
        format!(
            "{} critical · {} warning",
            count_status("critical"),
            count_status("warning")
        ),
    );
    card(
        tr(en, "Startup item", "Startup items"),
        data.startup_items.len().to_string(),
        tr(en, "entri terdaftar", "registered entries").to_string(),
    );
    card(
        tr(en, "Scheduled Tasks", "Scheduled Tasks"),
        data.scheduled_tasks.len().to_string(),
        tr(en, "task terbaca", "tasks collected").to_string(),
    );
    card(
        tr(en, "Koneksi jaringan", "Network connections"),
        data.network_connections.len().to_string(),
        format!("{listening} {}", tr(en, "listen/UDP", "listen/UDP")),
    );
    card(
        tr(en, "Aturan firewall", "Firewall rules"),
        data.firewall_blocks.len().to_string(),
        tr(en, "blokir SandiDesk", "SandiDesk blocks").to_string(),
    );
    card(
        tr(en, "Aplikasi terpasang", "Installed apps"),
        data.installed_apps.len().to_string(),
        tr(en, "entri registry", "registry entries").to_string(),
    );
    card(
        tr(en, "Tweak privasi", "Privacy tweaks"),
        format!("{hardened}/{}", data.privacy_tweaks.len()),
        tr(en, "sudah diperketat", "hardened").to_string(),
    );
    card(
        tr(en, "Baseline & audit trail", "Baselines & audit trail"),
        format!("{} / {}", data.baselines.len(), data.recent_audit.len()),
        tr(en, "baseline / entri terbaru", "baselines / recent entries").to_string(),
    );
    h.push_str("</div>");

    // 1. Audit keamanan
    h.push_str("<section><h2>1. ");
    h.push_str(tr(en, "Audit Keamanan", "Security Audit"));
    h.push_str("</h2>");
    if let Some(a) = audit {
        h.push_str(&format!(
            "<p class=\"muted\">{}: <strong>{}/100</strong> · {}: {} · {}: {}</p>",
            esc(tr(en, "Skor", "Score")),
            a.score,
            esc(tr(en, "Diperiksa", "Checked")),
            esc(&a.checked_at),
            esc(tr(en, "Status admin", "Admin status")),
            yes_no(en, a.is_admin)
        ));
        if a.checks.is_empty() {
            h.push_str(&empty_note(en));
        } else {
            h.push_str("<table><thead><tr><th>");
            h.push_str(tr(en, "Pemeriksaan", "Check"));
            h.push_str("</th><th>");
            h.push_str(tr(en, "Status", "Status"));
            h.push_str("</th><th>");
            h.push_str(tr(en, "Ringkasan", "Summary"));
            h.push_str("</th></tr></thead><tbody>");
            for c in &a.checks {
                let st = c.status.to_ascii_lowercase();
                let st_cls = match st.as_str() {
                    "ok" | "warning" | "critical" => st.as_str(),
                    _ => "unknown",
                };
                h.push_str(&format!(
                    "<tr><td><strong>{}</strong>{}</td><td><span class=\"st st-{st_cls}\">{}</span></td><td>{}<br><span class=\"muted\">{}</span></td></tr>",
                    esc(&c.title),
                    if c.detail.trim().is_empty() {
                        String::new()
                    } else {
                        format!("<br><span class=\"muted\">ID: {}</span>", esc(&c.id))
                    },
                    esc(&c.status),
                    esc(&c.summary),
                    esc(&c.detail)
                ));
            }
            h.push_str("</tbody></table>");
        }
    } else {
        h.push_str(&empty_note(en));
    }
    h.push_str("</section>");

    // 2. Hardening Checklist (F4)
    h.push_str("<section><h2>2. ");
    h.push_str(tr(en, "Hardening Checklist", "Hardening Checklist"));
    h.push_str("</h2>");
    if let Some(hd) = &data.hardening {
        let c = &hd.counts;
        h.push_str(&format!(
            "<p class=\"muted\"><strong>{}: {}/100</strong> &middot; OK {} &middot; {} {} &middot; {} {} &middot; {} {}</p>",
            tr(en, "Skor hardening", "Hardening score"),
            hd.score,
            c.ok,
            tr(en, "Rekomendasi", "Recommend"),
            c.recommend,
            tr(en, "Gagal", "Fail"),
            c.fail,
            tr(en, "Tidak diketahui", "Unknown"),
            c.unknown
        ));
        if !hd.policy_reference.trim().is_empty() {
            h.push_str(&format!(
                "<p class=\"muted\">{}: {}</p>",
                tr(en, "Referensi kebijakan", "Policy reference"),
                esc(&hd.policy_reference)
            ));
        }
        let rows: Vec<Vec<String>> = hd
            .items
            .iter()
            .map(|it| {
                vec![
                    it.category.clone(),
                    it.title.clone(),
                    it.status.clone(),
                    it.current.clone(),
                    it.recommendation.clone(),
                ]
            })
            .collect();
        h.push_str(&html_table(
            en,
            &["Kategori", "Pemeriksaan", "Status", "Kondisi", "Rekomendasi"],
            &rows,
            &[],
        ));
    } else {
        h.push_str(&empty_note(en));
    }
    h.push_str("</section>");

    // 3. Sistem
    h.push_str("<section><h2>3. ");
    h.push_str(tr(en, "Identitas & Spesifikasi Sistem", "System Identity & Specifications"));
    h.push_str("</h2>");
    let mut sys_rows: Vec<(String, String)> = Vec::new();
    let host_val = data
        .hardware_spec
        .as_ref()
        .map(|hw| hw.computer_name.clone())
        .filter(|s| !s.trim().is_empty())
        .or_else(|| data.system_snapshot.as_ref().map(|s| s.hostname.clone()))
        .unwrap_or_default();
    sys_rows.push(("Hostname".to_string(), host_val));
    if let Some(s) = &data.system_snapshot {
        sys_rows.push((
            tr(en, "Pengguna", "User").to_string(),
            format!("{} ({})", s.username, if s.is_admin { "Admin" } else { "User" }),
        ));
        sys_rows.push((
            tr(en, "OS", "OS").to_string(),
            format!("{} (kernel {})", s.os_version, s.kernel_version),
        ));
        sys_rows.push((
            tr(en, "CPU", "CPU").to_string(),
            format!(
                "{} · {} {} MHz",
                s.cpu_brand, s.physical_cores, s.cpu_frequency_mhz
            ),
        ));
        sys_rows.push((
            "RAM".to_string(),
            format!("{} / {}", fmt_bytes(s.memory_used), fmt_bytes(s.memory_total)),
        ));
        if let Some(g) = &s.gpu {
            sys_rows.push(("GPU".to_string(), g.name.clone()));
        }
        if let Some(b) = &s.battery {
            sys_rows.push((
                tr(en, "Baterai", "Battery").to_string(),
                format!("{}% · {}", b.percent, b.status),
            ));
        }
        sys_rows.push((
            tr(en, "Uptime", "Uptime").to_string(),
            fmt_duration(s.uptime_secs),
        ));
    }
    if let Some(hw) = &data.hardware_spec {
        if hw.os_display_version.trim().len() > 0 {
            sys_rows.push((
                tr(en, "Versi OS", "OS version").to_string(),
                format!("{} · build {}", hw.os_display_version, hw.os_build),
            ));
        }
        if !hw.gpu.is_empty() && data.system_snapshot.as_ref().and_then(|s| s.gpu.as_ref()).is_none() {
            sys_rows.push(("GPU".to_string(), hw.gpu.join(", ")));
        }
        if !hw.ram_summary.trim().is_empty() && !sys_rows.iter().any(|(k, _)| k == "RAM") {
            sys_rows.push(("RAM".to_string(), hw.ram_summary.clone()));
        }
        if !hw.motherboard.trim().is_empty() {
            sys_rows.push(("Motherboard".to_string(), hw.motherboard.clone()));
        }
        if !hw.bios.trim().is_empty() {
            sys_rows.push((
                "BIOS".to_string(),
                format!("{} {}", hw.bios, hw.bios_release_date).trim().to_string(),
            ));
        }
        if !hw.boot_mode.trim().is_empty() {
            sys_rows.push((
                tr(en, "Mode boot", "Boot mode").to_string(),
                format!(
                    "{} · Secure Boot: {} · TPM: {}",
                    hw.boot_mode,
                    hw.secure_boot.map(|b| yes_no(en, b)).unwrap_or("—"),
                    hw.tpm_present.map(|b| yes_no(en, b)).unwrap_or("—")
                ),
            ));
        }
        sys_rows.push((
            tr(en, "Serial number", "Serial number").to_string(),
            hw.serial_number.clone(),
        ));
        if !hw.ipv4_addresses.is_empty() {
            sys_rows.push(("IPv4".to_string(), hw.ipv4_addresses.join(", ")));
        }
        if !hw.mac_addresses.is_empty() {
            sys_rows.push(("MAC".to_string(), hw.mac_addresses.join(", ")));
        }
    }
    if data.system_snapshot.is_none() && data.hardware_spec.is_none() {
        h.push_str(&empty_note(en));
    } else {
        h.push_str(&kv_table(en, &sys_rows));
    }
    h.push_str("</section>");

    // 4. Startup & scheduled tasks
    h.push_str("<section><h2>4. ");
    h.push_str(tr(en, "Startup & Scheduled Tasks", "Startup & Scheduled Tasks"));
    h.push_str("</h2><h3>");
    h.push_str(tr(en, "Startup Item", "Startup Items"));
    h.push_str(&format!(" ({})</h3>", data.startup_items.len()));
    if data.startup_items.is_empty() {
        h.push_str(&empty_note(en));
    } else {
        let shown = 300usize.min(data.startup_items.len());
        let rows: Vec<Vec<String>> = data.startup_items.iter().take(shown).map(|it| {
            vec![
                it.name.clone(),
                it.command.clone(),
                it.location.clone(),
                it.scope.clone(),
                format!("{} — {}", it.impact, it.impact_reason),
            ]
        }).collect();
        h.push_str(&html_table(en, &["Nama", "Command", "Lokasi", "Scope", "Dampak"], &rows, &[1]));
        h.push_str(&cap_note(en, shown, data.startup_items.len()));
    }
    h.push_str("<h3>");
    h.push_str(tr(en, "Scheduled Tasks", "Scheduled Tasks"));
    h.push_str(&format!(" ({})</h3>", data.scheduled_tasks.len()));
    if data.scheduled_tasks.is_empty() {
        h.push_str(&empty_note(en));
    } else {
        let shown = 300usize.min(data.scheduled_tasks.len());
        let rows: Vec<Vec<String>> = data.scheduled_tasks.iter().take(shown).map(|t| {
            vec![
                t.name.clone(),
                t.task_path.clone(),
                t.state.clone(),
                t.execute.clone(),
                t.arguments.clone(),
                t.author.clone(),
            ]
        }).collect();
        h.push_str(&html_table(en, &["Nama", "Path", "State", "Execute", "Arguments", "Author"], &rows, &[3, 4]));
        h.push_str(&cap_note(en, shown, data.scheduled_tasks.len()));
    }
    h.push_str("</section>");

    // 5. Jaringan
    h.push_str("<section><h2>5. ");
    h.push_str(tr(en, "Jaringan & Firewall", "Network & Firewall"));
    h.push_str("</h2>");
    if let Some(d) = &data.network_diagnostics {
        let mut rows: Vec<(String, String)> = Vec::new();
        rows.push((
            tr(en, "Wi-Fi terhubung", "Wi-Fi connected").to_string(),
            yes_no(en, d.wifi_connected).to_string(),
        ));
        if !d.ssid.trim().is_empty() {
            rows.push(("SSID".to_string(), d.ssid.clone()));
        }
        if !d.radio_type.trim().is_empty() {
            rows.push(("Radio".to_string(), d.radio_type.clone()));
        }
        if !d.gateway.trim().is_empty() {
            rows.push(("Gateway".to_string(), d.gateway.clone()));
        }
        if !d.dns_servers.is_empty() {
            rows.push(("DNS".to_string(), d.dns_servers.join(", ")));
        }
        let mut ping_parts: Vec<String> = Vec::new();
        if let Some(v) = d.ping_cloudflare_ms {
            ping_parts.push(format!("Cloudflare {v} ms"));
        }
        if let Some(v) = d.ping_google_ms {
            ping_parts.push(format!("Google {v} ms"));
        }
        if !ping_parts.is_empty() {
            rows.push(("Ping".to_string(), ping_parts.join(" · ")));
        }
        h.push_str(&kv_table(en, &rows));
    }
    h.push_str("<h3>");
    h.push_str(tr(en, "Koneksi Jaringan", "Network Connections"));
    h.push_str(&format!(" ({})</h3>", data.network_connections.len()));
    if data.network_connections.is_empty() {
        h.push_str(&empty_note(en));
    } else {
        let shown = 300usize.min(data.network_connections.len());
        let rows: Vec<Vec<String>> = data.network_connections.iter().take(shown).map(|c| {
            vec![
                c.protocol.clone(),
                format!("{}:{}", c.local_address, c.local_port),
                if c.remote_address.trim().is_empty() {
                    String::new()
                } else {
                    format!("{}:{}", c.remote_address, c.remote_port)
                },
                c.state.clone(),
                c.pid.to_string(),
                c.process_name.clone(),
                c.ioc_matches.join(" | "),
            ]
        }).collect();
        h.push_str(&html_table(en, &["Protokol", "Lokal", "Remote", "State", "PID", "Proses", "Watchlist"], &rows, &[1, 2, 4]));
        h.push_str(&cap_note(en, shown, data.network_connections.len()));
    }
    h.push_str("<h3>");
    h.push_str(tr(en, "Aturan Firewall SandiDesk", "SandiDesk Firewall Rules"));
    h.push_str(&format!(" ({})</h3>", data.firewall_blocks.len()));
    if data.firewall_blocks.is_empty() {
        h.push_str(&empty_note(en));
    } else {
        let shown = 200usize.min(data.firewall_blocks.len());
        let rows: Vec<Vec<String>> = data.firewall_blocks.iter().take(shown).map(|r| {
            vec![
                r.display_name.clone(),
                r.program.clone(),
                r.direction.clone(),
                yes_no(en, r.enabled).to_string(),
            ]
        }).collect();
        h.push_str(&html_table(en, &["Display Name", "Program", "Arah", "Aktif"], &rows, &[1]));
        h.push_str(&cap_note(en, shown, data.firewall_blocks.len()));
    }
    h.push_str("</section>");

    // 6. Aplikasi terpasang
    h.push_str("<section><h2>6. ");
    h.push_str(tr(en, "Aplikasi Terpasang", "Installed Applications"));
    h.push_str(&format!(" ({})</h2>", data.installed_apps.len()));
    if data.installed_apps.is_empty() {
        h.push_str(&empty_note(en));
    } else {
        let shown = 250usize.min(data.installed_apps.len());
        let rows: Vec<Vec<String>> = data.installed_apps.iter().take(shown).map(|a| {
            vec![
                a.name.clone(),
                a.publisher.clone(),
                a.version.clone(),
                a.install_date.clone(),
                if a.size_kb > 0 { fmt_bytes(a.size_kb.saturating_mul(1024)) } else { String::new() },
            ]
        }).collect();
        h.push_str(&html_table(en, &["Nama", "Publisher", "Versi", "Tanggal Install", "Ukuran"], &rows, &[]));
        h.push_str(&cap_note(en, shown, data.installed_apps.len()));
    }
    h.push_str("</section>");

    // 7. Privasi & power
    h.push_str("<section><h2>7. ");
    h.push_str(tr(en, "Privasi & Power Plan", "Privacy & Power Plans"));
    h.push_str("</h2><h3>");
    h.push_str(tr(en, "Tweak Privasi", "Privacy Tweaks"));
    h.push_str(&format!(" ({}/{})</h3>", hardened, data.privacy_tweaks.len()));
    if data.privacy_tweaks.is_empty() {
        h.push_str(&empty_note(en));
    } else {
        let rows: Vec<Vec<String>> = data.privacy_tweaks.iter().map(|p| {
            vec![
                p.title.clone(),
                p.category.clone(),
                p.status_label.clone(),
                p.description.clone(),
            ]
        }).collect();
        h.push_str(&html_table(en, &["Tweak", "Kategori", "Status", "Deskripsi"], &rows, &[]));
    }
    h.push_str("<h3>Power Plan</h3>");
    if data.power_plans.is_empty() {
        h.push_str(&empty_note(en));
    } else {
        let rows: Vec<Vec<String>> = data.power_plans.iter().map(|p| {
            vec![
                p.name.clone(),
                p.guid.clone(),
                if p.is_active { tr(en, "Aktif", "Active").to_string() } else { String::new() },
            ]
        }).collect();
        h.push_str(&html_table(en, &["Nama", "GUID", "Status"], &rows, &[1]));
    }
    h.push_str("</section>");

    // 8. Hosts
    h.push_str("<section><h2>8. ");
    h.push_str(tr(en, "File Hosts", "Hosts File"));
    h.push_str("</h2>");
    if let Some(hosts) = &data.hosts {
        h.push_str(&format!(
            "<p class=\"muted\"><span class=\"mono\">{}</span> · {} {} · {} local · {} adblock · {} suspicious</p>",
            esc(&hosts.hosts_path),
            hosts.total_entries,
            esc(tr(en, "entri", "entries")),
            hosts.local_count,
            hosts.adblock_count,
            hosts.suspicious_count
        ));
        let suspicious: Vec<_> = hosts.entries.iter().filter(|e| e.classification == "suspicious").collect();
        if suspicious.is_empty() {
            h.push_str(&format!(
                "<p class=\"muted\">{}</p>",
                tr(en, "Tidak ada entri hosts yang ditandai mencurigakan.", "No hosts entries classified as suspicious.")
            ));
        } else {
            let shown = 150usize.min(suspicious.len());
            let rows: Vec<Vec<String>> = suspicious.iter().take(shown).map(|e| {
                vec![
                    e.line_number.to_string(),
                    e.ip.clone(),
                    e.domains.join(", "),
                    e.reason.clone(),
                ]
            }).collect();
            h.push_str(&html_table(en, &["Baris", "IP", "Domain", "Alasan"], &rows, &[0, 1]));
            h.push_str(&cap_note(en, shown, suspicious.len()));
        }
    } else {
        h.push_str(&empty_note(en));
    }
    h.push_str("</section>");

    // 9. Baseline tersimpan
    h.push_str("<section><h2>9. ");
    h.push_str(tr(en, "Baseline Tersimpan", "Stored Baselines"));
    h.push_str(&format!(" ({})</h2>", data.baselines.len()));
    if data.baselines.is_empty() {
        h.push_str(&empty_note(en));
    } else {
        let shown = 50usize.min(data.baselines.len());
        let rows: Vec<Vec<String>> = data.baselines.iter().take(shown).map(|b| {
            vec![
                b.id.clone(),
                b.label.clone(),
                b.created_at.clone(),
                b.hostname.clone(),
                b.counts.startup.to_string(),
                b.counts.scheduled_tasks.to_string(),
                b.counts.installed_apps.to_string(),
                b.failed_categories.len().to_string(),
            ]
        }).collect();
        h.push_str(&html_table(en, &["ID", "Label", "Dibuat", "Hostname", "Startup", "Tasks", "Apps", "Gagal"], &rows, &[0]));
        h.push_str(&cap_note(en, shown, data.baselines.len()));
    }
    h.push_str("</section>");

    // 10. Audit trail terbaru
    h.push_str("<section><h2>10. ");
    h.push_str(tr(en, "Audit Trail Terbaru", "Recent Audit Trail"));
    h.push_str(&format!(" ({})</h2>", data.recent_audit.len()));
    if data.recent_audit.is_empty() {
        h.push_str(&empty_note(en));
    } else {
        let rows: Vec<Vec<String>> = data.recent_audit.iter().map(|a| {
            vec![
                a.ts.clone(),
                a.action.clone(),
                a.target.clone(),
                a.params_summary.clone(),
                a.result.clone(),
                yes_no(en, a.elevated).to_string(),
            ]
        }).collect();
        h.push_str(&html_table(en, &["Waktu (UTC)", "Aksi", "Target", "Parameter", "Hasil", "Elevated"], &rows, &[0, 1]));
    }
    h.push_str("</section>");

    // Footer
    h.push_str("<footer><strong>");
    h.push_str(tr(en, "Verifikasi integritas paket bukti", "Evidence pack integrity verification"));
    h.push_str("</strong><ol class=\"verify\"><li>");
    h.push_str(tr(
        en,
        "<code>manifest.json</code> mencantumkan ukuran dan SHA-256 untuk <code>report.html</code> dan <code>data.json</code>.",
        "<code>manifest.json</code> lists size and SHA-256 for <code>report.html</code> and <code>data.json</code>.",
    ));
    h.push_str("</li><li>");
    h.push_str(tr(
        en,
        "<code>manifest.sha256</code> berisi SHA-256 dari <code>manifest.json</code>.",
        "<code>manifest.sha256</code> contains the SHA-256 of <code>manifest.json</code>.",
    ));
    h.push_str("</li><li><code>Get-FileHash report.html -Algorithm SHA256</code> · <code>Get-FileHash manifest.json -Algorithm SHA256</code></li></ol>");
    h.push_str(&format!(
        "<p>{}: <span class=\"mono\">{}</span> · {} v{} · {}</p>",
        tr(en, "Paket", "Pack"),
        esc(&m.pack_id),
        esc(tr(en, "SandiDesk", "SandiDesk")),
        env!("CARGO_PKG_VERSION"),
        tr(en, "Dibuat lokal tanpa telemetry.", "Generated locally without telemetry.")
    ));
    // Template laporan (opsional dari user): catatan footer
    h.push_str(&crate::reports::template_footer_html(&report_tpl));
    h.push_str("</footer></div></body></html>");
    h
}

// ---------------------------------------------------------------------------
// Tulis & baca paket
// ---------------------------------------------------------------------------

fn next_pack_id(dir: &Path, stamp: &str) -> String {
    let first = format!("EP-{stamp}");
    if !dir.join(&first).exists() {
        return first;
    }
    for i in 2..10_000u32 {
        let candidate = format!("EP-{stamp}-{i}");
        if !dir.join(&candidate).exists() {
            return candidate;
        }
    }
    format!("EP-{stamp}-{}", std::process::id())
}

/// Bangun paket bukti lengkap di `%LOCALAPPDATA%\SandiDesk\evidence\`.
pub fn generate_evidence_pack(
    options: EvidenceOptions,
    state: &Mutex<MonitorState>,
) -> Result<EvidencePackResult, String> {
    let root = paths::evidence_dir();
    fs::create_dir_all(&root)
        .map_err(|e| localized_err("Gagal membuat folder evidence", "Failed to create evidence folder", e))?;
    let pack_id = next_pack_id(&root, &paths::local_stamp());
    let generated_at = paths::utc_now_rfc3339();
    let (collected, warnings) = collect_raw(state);
    let data = redact_collected(collected, &options, &pack_id, &generated_at, warnings);
    let en = crate::i18n::is_en();

    let data_json = format!(
        "{}\n",
        serde_json::to_string_pretty(&data)
            .map_err(|e| localized_err("Gagal serialisasi data bukti", "Failed to serialize evidence data", e))?
    );
    let report_html = render_report_html(&data, en);
    let report_bytes = report_html.as_bytes();
    let data_bytes = data_json.as_bytes();

    let mut manifest = EvidenceManifest {
        schema: EVIDENCE_SCHEMA,
        pack_id: pack_id.clone(),
        generated_at: generated_at.clone(),
        tool: data.metadata.tool.clone(),
        app_version: data.metadata.app_version.clone(),
        case_ref: data.metadata.case_ref.clone(),
        examiner: data.metadata.examiner.clone(),
        organization: data.metadata.organization.clone(),
        redaction: data.metadata.redaction.clone(),
        redacted_fields: data.metadata.redacted_fields.clone(),
        files: vec![
            ManifestFile {
                path: "report.html".to_string(),
                size_bytes: report_bytes.len() as u64,
                sha256: sha256_hex(report_bytes),
            },
            ManifestFile {
                path: "data.json".to_string(),
                size_bytes: data_bytes.len() as u64,
                sha256: sha256_hex(data_bytes),
            },
        ],
    };
    manifest.files.sort_by(|a, b| a.path.cmp(&b.path));
    let manifest_json = format!(
        "{}\n",
        serde_json::to_string_pretty(&manifest)
            .map_err(|e| localized_err("Gagal serialisasi manifest", "Failed to serialize manifest", e))?
    );
    let manifest_bytes = manifest_json.as_bytes();
    let manifest_sha256 = sha256_hex(manifest_bytes);
    let checksum_text = format!("{manifest_sha256}  manifest.json\n");

    let pack_dir = root.join(&pack_id);
    fs::create_dir(&pack_dir)
        .map_err(|e| localized_err("Gagal membuat folder paket bukti", "Failed to create evidence pack folder", e))?;

    let write_all = || -> Result<(), String> {
        let report_path = pack_dir.join("report.html");
        let data_path = pack_dir.join("data.json");
        let manifest_path = pack_dir.join("manifest.json");
        let checksum_path = pack_dir.join("manifest.sha256");
        fs::write(&report_path, report_bytes)
            .map_err(|e| localized_err("Gagal menulis report.html", "Failed to write report.html", e))?;
        fs::write(&data_path, data_bytes)
            .map_err(|e| localized_err("Gagal menulis data.json", "Failed to write data.json", e))?;
        fs::write(&manifest_path, manifest_bytes)
            .map_err(|e| localized_err("Gagal menulis manifest.json", "Failed to write manifest.json", e))?;
        fs::write(&checksum_path, checksum_text.as_bytes())
            .map_err(|e| localized_err("Gagal menulis manifest.sha256", "Failed to write manifest.sha256", e))?;
        Ok(())
    };

    if let Err(e) = write_all() {
        let _ = fs::remove_dir_all(&pack_dir);
        return Err(e);
    }

    let total_bytes = report_bytes.len() as u64
        + data_bytes.len() as u64
        + manifest_bytes.len() as u64
        + checksum_text.len() as u64;

    Ok(EvidencePackResult {
        pack_id: pack_id.clone(),
        directory: pack_dir.to_string_lossy().into_owned(),
        report_path: pack_dir.join("report.html").to_string_lossy().into_owned(),
        data_path: pack_dir.join("data.json").to_string_lossy().into_owned(),
        manifest_path: pack_dir.join("manifest.json").to_string_lossy().into_owned(),
        checksum_path: pack_dir.join("manifest.sha256").to_string_lossy().into_owned(),
        manifest_sha256,
        total_bytes,
        redacted_fields: data.metadata.redacted_fields.clone(),
        warnings: data.metadata.collection_warnings.clone(),
    })
}

fn dir_size_4(files: &[std::path::PathBuf]) -> u64 {
    files
        .iter()
        .filter_map(|p| fs::metadata(p).ok())
        .map(|m| m.len())
        .sum()
}

pub fn list_evidence_packs_in(root: &Path) -> Vec<EvidencePackSummary> {
    let Ok(rd) = fs::read_dir(root) else {
        return Vec::new();
    };
    let mut out = Vec::new();
    for entry in rd.flatten() {
        let dir = entry.path();
        if !dir.is_dir() {
            continue;
        }
        let Some(dir_name) = dir.file_name().and_then(|n| n.to_str()) else {
            continue;
        };
        if !paths::is_safe_file_name(dir_name) {
            continue;
        }
        let manifest_path = dir.join("manifest.json");
        let Ok(bytes) = fs::read(&manifest_path) else {
            continue;
        };
        let Ok(manifest) = serde_json::from_slice::<EvidenceManifest>(&bytes) else {
            continue;
        };
        if manifest.schema != EVIDENCE_SCHEMA || manifest.pack_id.trim().is_empty() {
            continue;
        }
        let manifest_sha256 = sha256_hex(&bytes);
        let size_bytes = dir_size_4(&[
            dir.join("report.html"),
            dir.join("data.json"),
            manifest_path,
            dir.join("manifest.sha256"),
        ]);
        out.push(EvidencePackSummary {
            pack_id: manifest.pack_id,
            generated_at: manifest.generated_at,
            case_ref: manifest.case_ref,
            examiner: manifest.examiner,
            organization: manifest.organization,
            directory: dir.to_string_lossy().into_owned(),
            manifest_sha256,
            size_bytes,
            redacted_fields: manifest.redacted_fields,
        });
    }
    out.sort_by(|a, b| b.generated_at.cmp(&a.generated_at).then_with(|| b.pack_id.cmp(&a.pack_id)));
    out
}

pub fn list_evidence_packs() -> Vec<EvidencePackSummary> {
    list_evidence_packs_in(&paths::evidence_dir())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn masks_ipv4_and_mac_tokens_but_not_versions_or_timestamps() {
        let s = "TCP 192.168.1.10:445 -> 10.0.0.5:443; MAC AA:BB:CC:DD:EE:FF; time 10:30:00; ver 10.0.26100.1; v1.2.3.4; 999.1.1.1";
        let out = mask_ip_mac_tokens(s);
        assert!(out.contains("TCP [REDACTED-IP]:445 -> [REDACTED-IP]:443"));
        assert!(out.contains("MAC [REDACTED-MAC]"));
        assert!(out.contains("time 10:30:00"));
        assert!(out.contains("ver 10.0.26100.1"));
        assert!(out.contains("v1.2.3.4"));
        assert!(out.contains("999.1.1.1"));
        assert!(!out.contains("192.168.1.10"));
        assert!(!out.contains("AA:BB:CC"));
    }

    #[test]
    fn replaces_hostname_case_insensitively() {
        assert_eq!(
            replace_ci("Host PC-SANDI-01 / pc-sandi-01", "PC-SANDI-01", "[REDACTED-HOST]"),
            "Host [REDACTED-HOST] / [REDACTED-HOST]"
        );
    }

    #[test]
    fn redacts_username_only_in_path_segments_or_full_value() {
        assert_eq!(
            redact_user_token(r"C:\Users\Administrator\AppData\Roaming", "Administrator", "[REDACTED-USER]"),
            r"C:\Users\[REDACTED-USER]\AppData\Roaming"
        );
        assert_eq!(redact_user_token("Administrator", "Administrator", "[REDACTED-USER]"), "[REDACTED-USER]");
        assert_eq!(
            redact_user_token("Run as Administrator for elevated access", "Administrator", "[REDACTED-USER]"),
            "Run as Administrator for elevated access"
        );
    }

    #[test]
    fn redacts_nested_json_values() {
        let mut value = serde_json::json!({
            "host": "PC-SANDI-01",
            "path": r"C:\Users\budi\file.txt",
            "nested": ["budi", "PC-SANDI-01", {"ip": "192.168.0.7", "mac": "AA-BB-CC-DD-EE-FF"}]
        });
        let f = |s: &str| {
            let mut out = replace_ci(s, "PC-SANDI-01", "[REDACTED-HOST]");
            out = redact_user_token(&out, "budi", "[REDACTED-USER]");
            mask_ip_mac_tokens(&out)
        };
        redact_json_strings(&mut value, &f);
        let text = value.to_string();
        assert!(!text.contains("PC-SANDI-01"));
        assert!(!text.contains("budi"));
        assert!(!text.contains("192.168.0.7"));
        assert!(!text.contains("AA-BB-CC"));
        assert!(text.contains("[REDACTED-HOST]"));
        assert!(text.contains("[REDACTED-USER]"));
    }

    #[test]
    fn renders_empty_evidence_without_panicking_and_escapes_text() {
        let mut data = EvidenceData::default();
        data.metadata.pack_id = "EP-20261226-101010".to_string();
        data.metadata.tool = "SandiDesk".to_string();
        data.metadata.app_version = "3.2.0".to_string();
        data.metadata.language = "id".to_string();
        data.metadata.notes = "<script>alert('x')</script>".to_string();
        let html = render_report_html(&data, false);
        assert!(html.contains("EP-20261226-101010"));
        assert!(html.contains("Paket Bukti Pemeriksaan"));
        assert!(html.contains("&lt;script&gt;alert(&#39;x&#39;)&lt;/script&gt;"));
        assert!(!html.contains("<script>alert"));
        assert!(html.contains("Tanpa redaksi"));
        let en = render_report_html(&data, true);
        assert!(en.contains("Examination Evidence Pack"));
    }

    #[test]
    fn lists_valid_pack_directories_only() {
        let root = std::env::temp_dir().join(format!(
            "sandidesk-evidence-list-{}-{}",
            std::process::id(),
            std::time::SystemTime::now()
                .duration_since(std::time::UNIX_EPOCH)
                .map(|d| d.as_nanos())
                .unwrap_or(0)
        ));
        let pack = root.join("EP-20261226-101010");
        fs::create_dir_all(&pack).unwrap();
        let manifest = EvidenceManifest {
            schema: EVIDENCE_SCHEMA,
            pack_id: "EP-20261226-101010".to_string(),
            generated_at: "2026-12-26T10:10:10Z".to_string(),
            tool: "SandiDesk".to_string(),
            app_version: "3.2.0".to_string(),
            case_ref: "CASE-1".to_string(),
            examiner: "A".to_string(),
            organization: "Unit".to_string(),
            redaction: RedactionOptions::default(),
            redacted_fields: vec![],
            files: vec![],
        };
        let manifest_bytes = serde_json::to_vec_pretty(&manifest).unwrap();
        fs::write(pack.join("manifest.json"), &manifest_bytes).unwrap();
        fs::write(pack.join("report.html"), "x").unwrap();
        fs::write(pack.join("data.json"), "{}").unwrap();
        fs::write(pack.join("manifest.sha256"), "abc  manifest.json\n").unwrap();
        fs::create_dir_all(root.join("not-a-pack")).unwrap();
        let list = list_evidence_packs_in(&root);
        assert_eq!(list.len(), 1);
        assert_eq!(list[0].pack_id, "EP-20261226-101010");
        assert_eq!(list[0].case_ref, "CASE-1");
        assert_eq!(list[0].manifest_sha256, sha256_hex(&manifest_bytes));
        assert!(list[0].size_bytes > 0);
        let _ = fs::remove_dir_all(&root);
    }
}
