//! F2 - Baseline Snapshot & Drift Diff.
//! Snapshot JSON disimpan di `%LOCALAPPDATA%\SandiDesk\baselines\b-YYYYMMDD-HHMMSS.json`.
//! Perbandingan dilakukan terhadap baseline lain atau kondisi sistem saat ini.

use crate::models::{
    FirewallRuleItem, HostsEntry, InstalledApp, PowerPlanInfo, PrivacyTweakItem,
    ScheduledTaskItem, SecurityCheckItem, StartupItem,
};
use crate::{monitor, network_shield, paths, security, storage, tools, MonitorState};
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::collections::{BTreeMap, BTreeSet};
use std::fs;
use std::path::Path;
use std::sync::Mutex;

pub const BASELINE_SCHEMA: u32 = 1;
pub const CATEGORY_KEYS: [&str; 9] = [
    "startup",
    "scheduledTasks",
    "hosts",
    "listeningPorts",
    "firewallRules",
    "installedApps",
    "privacyTweaks",
    "powerPlan",
    "securityChecks",
];

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct HostsSnapshot {
    #[serde(default)]
    pub path: String,
    #[serde(default)]
    pub sha256: String,
    #[serde(default)]
    pub content: String,
    #[serde(default)]
    pub total_entries: usize,
    #[serde(default)]
    pub suspicious_count: usize,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct PortSnapshot {
    pub protocol: String,
    pub local_port: String,
    pub processes: Vec<String>,
    pub addresses: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct BaselineCategories {
    #[serde(default)]
    pub startup: Vec<StartupItem>,
    #[serde(default)]
    pub scheduled_tasks: Vec<ScheduledTaskItem>,
    #[serde(default)]
    pub hosts: HostsSnapshot,
    #[serde(default)]
    pub listening_ports: Vec<PortSnapshot>,
    #[serde(default)]
    pub firewall_rules: Vec<FirewallRuleItem>,
    #[serde(default)]
    pub installed_apps: Vec<InstalledApp>,
    #[serde(default)]
    pub privacy_tweaks: Vec<PrivacyTweakItem>,
    #[serde(default)]
    pub power_plan: Vec<PowerPlanInfo>,
    #[serde(default)]
    pub security_checks: Vec<SecurityCheckItem>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BaselineDoc {
    pub schema: u32,
    pub id: String,
    #[serde(default)]
    pub label: String,
    pub created_at: String,
    pub app_version: String,
    pub hostname: String,
    pub is_admin: bool,
    #[serde(default)]
    pub warnings: Vec<String>,
    #[serde(default)]
    pub failed_categories: Vec<String>,
    #[serde(default)]
    pub categories: BaselineCategories,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct BaselineCounts {
    pub startup: usize,
    pub scheduled_tasks: usize,
    pub hosts_entries: usize,
    pub listening_ports: usize,
    pub firewall_rules: usize,
    pub installed_apps: usize,
    pub privacy_tweaks: usize,
    pub security_checks: usize,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BaselineSummary {
    pub id: String,
    pub label: String,
    pub created_at: String,
    pub hostname: String,
    pub app_version: String,
    pub size_bytes: u64,
    pub counts: BaselineCounts,
    #[serde(default)]
    pub failed_categories: Vec<String>,
    #[serde(default)]
    pub warnings: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DiffItem {
    pub key: String,
    pub summary: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ChangedItem {
    pub key: String,
    pub summary: String,
    pub before: String,
    pub after: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CategoryDiff {
    pub key: String,
    pub added: Vec<DiffItem>,
    pub removed: Vec<DiffItem>,
    pub changed: Vec<ChangedItem>,
    pub skipped: bool,
    #[serde(default)]
    pub note: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BaselineDiffReport {
    pub baseline_id: String,
    pub baseline_label: String,
    pub baseline_created_at: String,
    pub baseline_hostname: String,
    pub target_id: String,
    pub target_label: String,
    pub target_created_at: String,
    pub target_hostname: String,
    pub compared_to_current: bool,
    pub generated_at: String,
    pub has_drift: bool,
    pub total_added: usize,
    pub total_removed: usize,
    pub total_changed: usize,
    pub skipped_categories: usize,
    pub warnings: Vec<String>,
    pub categories: Vec<CategoryDiff>,
}

fn localized_err(id: &str, en: &str, detail: impl std::fmt::Display) -> String {
    if crate::i18n::is_en() {
        format!("{en}: {detail}")
    } else {
        format!("{id}: {detail}")
    }
}

pub fn valid_baseline_id(id: &str) -> bool {
    let Some(rest) = id.strip_prefix("b-") else {
        return false;
    };
    let mut parts = rest.split('-');
    let Some(date) = parts.next() else { return false };
    let Some(time) = parts.next() else { return false };
    let suffix = parts.next();
    if parts.next().is_some() {
        return false;
    }
    if date.len() != 8 || !date.bytes().all(|b| b.is_ascii_digit()) {
        return false;
    }
    if time.len() != 6 || !time.bytes().all(|b| b.is_ascii_digit()) {
        return false;
    }
    match suffix {
        None => true,
        Some(s) => !s.is_empty() && s.len() <= 4 && s.bytes().all(|b| b.is_ascii_digit()),
    }
}

fn baseline_path(dir: &Path, id: &str) -> Result<std::path::PathBuf, String> {
    if !valid_baseline_id(id) {
        return Err(crate::i18n::tr(
            "ID baseline tidak valid",
            "Invalid baseline ID",
        )
        .to_string());
    }
    Ok(dir.join(format!("{id}.json")))
}

fn sha256_hex(data: &[u8]) -> String {
    hex::encode(Sha256::digest(data))
}

fn hostname() -> String {
    std::env::var("COMPUTERNAME").unwrap_or_default()
}

fn summarize_doc(doc: &BaselineDoc, size_bytes: u64) -> BaselineSummary {
    let c = &doc.categories;
    BaselineSummary {
        id: doc.id.clone(),
        label: doc.label.clone(),
        created_at: doc.created_at.clone(),
        hostname: doc.hostname.clone(),
        app_version: doc.app_version.clone(),
        size_bytes,
        counts: BaselineCounts {
            startup: c.startup.len(),
            scheduled_tasks: c.scheduled_tasks.len(),
            hosts_entries: c.hosts.total_entries,
            listening_ports: c.listening_ports.len(),
            firewall_rules: c.firewall_rules.len(),
            installed_apps: c.installed_apps.len(),
            privacy_tweaks: c.privacy_tweaks.len(),
            security_checks: c.security_checks.len(),
        },
        failed_categories: doc.failed_categories.clone(),
        warnings: doc.warnings.clone(),
    }
}

fn gather_categories(state: &Mutex<MonitorState>) -> (BaselineCategories, Vec<String>, Vec<String>) {
    let mut cats = BaselineCategories::default();
    let mut warnings: Vec<String> = Vec::new();
    let mut failed: Vec<String> = Vec::new();

    let mark_failed = |key: &str, message: String, warnings: &mut Vec<String>, failed: &mut Vec<String>| {
        failed.push(key.to_string());
        warnings.push(message);
    };

    cats.startup = security::list_startup_items();

    match security::list_scheduled_tasks() {
        Ok(tasks) => cats.scheduled_tasks = tasks,
        Err(e) => mark_failed("scheduledTasks", format!("scheduledTasks: {e}"), &mut warnings, &mut failed),
    }

    match network_shield::inspect_hosts_file() {
        Ok(report) => {
            let path = network_shield::resolve_hosts_path();
            match fs::read_to_string(&path) {
                Ok(content) => {
                    let sha = sha256_hex(content.as_bytes());
                    cats.hosts = HostsSnapshot {
                        path: path.to_string_lossy().into_owned(),
                        sha256: sha,
                        content,
                        total_entries: report.total_entries,
                        suspicious_count: report.suspicious_count,
                    };
                }
                Err(e) => mark_failed("hosts", format!("hosts: {e}"), &mut warnings, &mut failed),
            }
        }
        Err(e) => mark_failed("hosts", format!("hosts: {e}"), &mut warnings, &mut failed),
    }

    match security::list_network_connections(state) {
        Ok(conns) => {
            // Agregasi port listen/bind per (protokol, port) supaya entri ganda IPv4/IPv6 tidak menduplikasi drift.
            let mut agg: BTreeMap<(String, String), (BTreeSet<String>, BTreeSet<String>)> = BTreeMap::new();
            for c in conns {
                let proto = c.protocol.trim().to_ascii_uppercase();
                let state_upper = c.state.to_ascii_uppercase();
                let is_listening = state_upper.contains("LISTEN") || proto.starts_with("UDP");
                if !is_listening || c.local_port.trim().is_empty() {
                    continue;
                }
                let entry = agg
                    .entry((proto.clone(), c.local_port.trim().to_string()))
                    .or_default();
                let proc_label = if c.process_name.trim().is_empty() {
                    format!("PID {}", c.pid)
                } else {
                    format!("{} ({})", c.process_name.trim(), c.pid)
                };
                entry.0.insert(proc_label);
                entry.1.insert(format!("{}:{}", c.local_address.trim(), c.local_port.trim()));
            }
            cats.listening_ports = agg
                .into_iter()
                .map(|((protocol, local_port), (processes, addresses))| PortSnapshot {
                    protocol,
                    local_port,
                    processes: processes.into_iter().collect(),
                    addresses: addresses.into_iter().collect(),
                })
                .collect();
        }
        Err(e) => mark_failed("listeningPorts", format!("listeningPorts: {e}"), &mut warnings, &mut failed),
    }

    match security::list_firewall_blocks() {
        Ok(rules) => cats.firewall_rules = rules,
        Err(e) => mark_failed("firewallRules", format!("firewallRules: {e}"), &mut warnings, &mut failed),
    }

    cats.installed_apps = storage::list_installed_apps();
    cats.privacy_tweaks = tools::get_privacy_tweaks();

    match tools::get_power_plans() {
        Ok(plans) => {
            cats.power_plan = plans.into_iter().filter(|p| p.is_active).collect();
        }
        Err(e) => mark_failed("powerPlan", format!("powerPlan: {e}"), &mut warnings, &mut failed),
    }

    let audit = security::run_security_audit();
    cats.security_checks = audit.checks;

    (cats, warnings, failed)
}

fn make_current_doc(state: &Mutex<MonitorState>) -> BaselineDoc {
    let (categories, warnings, failed_categories) = gather_categories(state);
    BaselineDoc {
        schema: BASELINE_SCHEMA,
        id: "current".to_string(),
        label: String::new(),
        created_at: paths::utc_now_rfc3339(),
        app_version: env!("CARGO_PKG_VERSION").to_string(),
        hostname: hostname(),
        is_admin: monitor::check_is_admin(),
        warnings,
        failed_categories,
        categories,
    }
}

fn next_baseline_id(dir: &Path, stamp: &str) -> String {
    let first = format!("b-{stamp}");
    if !dir.join(format!("{first}.json")).exists() {
        return first;
    }
    for i in 2..10_000u32 {
        let candidate = format!("b-{stamp}-{i}");
        if !dir.join(format!("{candidate}.json")).exists() {
            return candidate;
        }
    }
    format!("b-{stamp}-{}", std::process::id())
}

/// Ambil snapshot baseline baru. `label` opsional (maks 120 karakter).
pub fn create_baseline(label: Option<String>, state: &Mutex<MonitorState>) -> Result<BaselineSummary, String> {
    let dir = paths::baselines_dir();
    fs::create_dir_all(&dir)
        .map_err(|e| localized_err("Gagal membuat folder baseline", "Failed to create baselines folder", e))?;
    let id = next_baseline_id(&dir, &paths::local_stamp());
    let clean_label = paths::one_line(label.as_deref().unwrap_or(""), 120);
    let (categories, warnings, failed_categories) = gather_categories(state);
    let doc = BaselineDoc {
        schema: BASELINE_SCHEMA,
        id: id.clone(),
        label: clean_label,
        created_at: paths::utc_now_rfc3339(),
        app_version: env!("CARGO_PKG_VERSION").to_string(),
        hostname: hostname(),
        is_admin: monitor::check_is_admin(),
        warnings,
        failed_categories,
        categories,
    };
    let bytes = serde_json::to_vec_pretty(&doc)
        .map_err(|e| localized_err("Gagal serialisasi baseline", "Failed to serialize baseline", e))?;
    let final_path = dir.join(format!("{id}.json"));
    let tmp_path = dir.join(format!(".{id}.tmp"));
    fs::write(&tmp_path, &bytes)
        .map_err(|e| localized_err("Gagal menulis baseline", "Failed to write baseline", e))?;
    if let Err(e) = fs::rename(&tmp_path, &final_path) {
        let _ = fs::remove_file(&tmp_path);
        return Err(localized_err("Gagal menyimpan baseline", "Failed to save baseline", e));
    }
    Ok(summarize_doc(&doc, bytes.len() as u64))
}

pub fn list_baselines_in(dir: &Path) -> Vec<BaselineSummary> {
    let Ok(rd) = fs::read_dir(dir) else {
        return Vec::new();
    };
    let mut out: Vec<BaselineSummary> = Vec::new();
    for entry in rd.flatten() {
        let path = entry.path();
        let Some(name) = path.file_name().and_then(|n| n.to_str()) else {
            continue;
        };
        let Some(id) = name.strip_suffix(".json") else {
            continue;
        };
        if !valid_baseline_id(id) {
            continue;
        }
        let Ok(bytes) = fs::read(&path) else {
            continue;
        };
        let Ok(doc) = serde_json::from_slice::<BaselineDoc>(&bytes) else {
            continue;
        };
        if doc.id != id || doc.schema != BASELINE_SCHEMA {
            continue;
        }
        out.push(summarize_doc(&doc, bytes.len() as u64));
    }
    out.sort_by(|a, b| b.created_at.cmp(&a.created_at).then_with(|| b.id.cmp(&a.id)));
    out
}

pub fn list_baselines() -> Vec<BaselineSummary> {
    list_baselines_in(&paths::baselines_dir())
}

fn load_doc(dir: &Path, id: &str) -> Result<BaselineDoc, String> {
    let path = baseline_path(dir, id)?;
    let bytes = fs::read(&path).map_err(|e| {
        localized_err(
            "Baseline tidak ditemukan atau tidak bisa dibaca",
            "Baseline not found or unreadable",
            e,
        )
    })?;
    let doc: BaselineDoc = serde_json::from_slice(&bytes)
        .map_err(|e| localized_err("File baseline rusak", "Baseline file is corrupted", e))?;
    if doc.schema != BASELINE_SCHEMA || doc.id != id {
        return Err(crate::i18n::tr(
            "Baseline tidak kompatibel dengan versi ini",
            "Baseline is incompatible with this version",
        )
        .to_string());
    }
    Ok(doc)
}

pub fn delete_baseline(id: &str) -> Result<String, String> {
    let dir = paths::baselines_dir();
    let path = baseline_path(&dir, id)?;
    fs::remove_file(&path)
        .map_err(|e| localized_err("Gagal menghapus baseline", "Failed to delete baseline", e))?;
    Ok(crate::i18n::tr("Baseline dihapus.", "Baseline deleted.").to_string())
}

// ---------------------------------------------------------------------------
// Drift diff
// ---------------------------------------------------------------------------

type ItemMap = BTreeMap<String, (String, String)>; // key -> (summary, value)

fn clean(s: &str) -> String {
    paths::one_line(s, 180)
}

fn map_startup(items: &[StartupItem]) -> ItemMap {
    items
        .iter()
        .map(|it| {
            (
                it.id.clone(),
                (
                    clean(&it.name),
                    format!(
                        "{} | {} | {} | {}",
                        it.command,
                        it.location,
                        it.scope,
                        if it.enabled { "enabled" } else { "disabled" }
                    ),
                ),
            )
        })
        .collect()
}

fn map_scheduled(items: &[ScheduledTaskItem]) -> ItemMap {
    items
        .iter()
        .map(|it| {
            (
                format!("{}::{}", it.task_path, it.name),
                (
                    clean(&format!("{} — {}", it.task_path, it.name)),
                    format!("{} | {} {}", it.state, it.execute, it.arguments),
                ),
            )
        })
        .collect()
}

fn map_hosts(hosts: &HostsSnapshot) -> ItemMap {
    let mut map: ItemMap = BTreeMap::new();
    if !hosts.sha256.is_empty() {
        map.insert(
            "hosts.sha256".to_string(),
            (
                "Hash file hosts (SHA-256)".to_string(),
                format!("{} ({} entri, {} mencurigakan)", hosts.sha256, hosts.total_entries, hosts.suspicious_count),
            ),
        );
    }
    let entries: Vec<HostsEntry> = network_shield::parse_hosts_content(&hosts.content);
    for e in entries {
        let domains = e.domains.join(", ");
        if domains.trim().is_empty() {
            continue;
        }
        let key = format!("hosts.entry:{}", domains.to_ascii_lowercase());
        map.insert(
            key,
            (clean(&format!("{} → {}", domains, e.ip)), e.ip.clone()),
        );
    }
    map
}

fn map_ports(ports: &[PortSnapshot]) -> ItemMap {
    ports
        .iter()
        .map(|p| {
            let key = format!("{}:{}", p.protocol.to_ascii_uppercase(), p.local_port);
            let summary = clean(&format!(
                "{} {} — {}",
                p.protocol.to_ascii_uppercase(),
                p.local_port,
                p.processes.join(", ")
            ));
            let value = format!("{} | {}", p.processes.join(", "), p.addresses.join(", "));
            (key, (summary, value))
        })
        .collect()
}

fn map_firewall(rules: &[FirewallRuleItem]) -> ItemMap {
    rules
        .iter()
        .map(|r| {
            (
                r.display_name.clone(),
                (
                    clean(&r.display_name),
                    format!("{} | {} | enabled={}", r.program, r.direction, r.enabled),
                ),
            )
        })
        .collect()
}

fn map_installed(apps: &[InstalledApp]) -> ItemMap {
    apps.iter()
        .map(|a| {
            let key = format!(
                "{}|{}|{}",
                a.name.trim().to_ascii_lowercase(),
                a.publisher.trim().to_ascii_lowercase(),
                a.install_location.trim().to_ascii_lowercase()
            );
            let summary = clean(&format!("{} {}", a.name, a.version));
            let value = format!("{} | {} | {} KB", a.version, a.install_date, a.size_kb);
            (key, (summary, value))
        })
        .collect()
}

fn map_privacy(items: &[PrivacyTweakItem]) -> ItemMap {
    items
        .iter()
        .map(|it| {
            (
                it.id.clone(),
                (
                    clean(&it.title),
                    if it.is_hardened { "hardened" } else { "default" }.to_string(),
                ),
            )
        })
        .collect()
}

fn map_power_plan(plans: &[PowerPlanInfo]) -> ItemMap {
    let mut map: ItemMap = BTreeMap::new();
    if let Some(active) = plans.iter().find(|p| p.is_active) {
        map.insert(
            "active".to_string(),
            (clean(&active.name), active.guid.to_ascii_lowercase()),
        );
    }
    map
}

fn map_security(checks: &[SecurityCheckItem]) -> ItemMap {
    checks
        .iter()
        .map(|c| (c.id.clone(), (clean(&c.title), c.status.clone())))
        .collect()
}

fn category_map(key: &str, cats: &BaselineCategories) -> Option<ItemMap> {
    match key {
        "startup" => Some(map_startup(&cats.startup)),
        "scheduledTasks" => Some(map_scheduled(&cats.scheduled_tasks)),
        "hosts" => Some(map_hosts(&cats.hosts)),
        "listeningPorts" => Some(map_ports(&cats.listening_ports)),
        "firewallRules" => Some(map_firewall(&cats.firewall_rules)),
        "installedApps" => Some(map_installed(&cats.installed_apps)),
        "privacyTweaks" => Some(map_privacy(&cats.privacy_tweaks)),
        "powerPlan" => Some(map_power_plan(&cats.power_plan)),
        "securityChecks" => Some(map_security(&cats.security_checks)),
        _ => None,
    }
}

pub fn category_label(key: &str, en: bool) -> &'static str {
    match (key, en) {
        ("startup", false) => "Startup",
        ("startup", true) => "Startup",
        ("scheduledTasks", false) => "Scheduled Tasks",
        ("scheduledTasks", true) => "Scheduled Tasks",
        ("hosts", false) => "File Hosts",
        ("hosts", true) => "Hosts File",
        ("listeningPorts", false) => "Port Mendengarkan",
        ("listeningPorts", true) => "Listening Ports",
        ("firewallRules", false) => "Aturan Firewall SandiDesk",
        ("firewallRules", true) => "SandiDesk Firewall Rules",
        ("installedApps", false) => "Aplikasi Terpasang",
        ("installedApps", true) => "Installed Apps",
        ("privacyTweaks", false) => "Tweak Privasi",
        ("privacyTweaks", true) => "Privacy Tweaks",
        ("powerPlan", false) => "Power Plan",
        ("powerPlan", true) => "Power Plan",
        ("securityChecks", false) => "Pemeriksaan Audit Keamanan",
        ("securityChecks", true) => "Security Audit Checks",
        (_, false) => "Kategori",
        (_, true) => "Category",
    }
}

fn compare_category(key: &str, base: &BaselineCategories, target: &BaselineCategories) -> CategoryDiff {
    let bm = category_map(key, base).unwrap_or_default();
    let tm = category_map(key, target).unwrap_or_default();
    let mut added = Vec::new();
    let mut removed = Vec::new();
    let mut changed = Vec::new();

    for (k, (summary, value)) in &tm {
        match bm.get(k) {
            None => added.push(DiffItem {
                key: k.clone(),
                summary: summary.clone(),
            }),
            Some((_, before)) if before != value => changed.push(ChangedItem {
                key: k.clone(),
                summary: summary.clone(),
                before: before.clone(),
                after: value.clone(),
            }),
            _ => {}
        }
    }
    for (k, (summary, _)) in &bm {
        if !tm.contains_key(k) {
            removed.push(DiffItem {
                key: k.clone(),
                summary: summary.clone(),
            });
        }
    }
    added.sort_by(|a, b| a.summary.cmp(&b.summary).then_with(|| a.key.cmp(&b.key)));
    removed.sort_by(|a, b| a.summary.cmp(&b.summary).then_with(|| a.key.cmp(&b.key)));
    changed.sort_by(|a, b| a.summary.cmp(&b.summary).then_with(|| a.key.cmp(&b.key)));

    CategoryDiff {
        key: key.to_string(),
        added,
        removed,
        changed,
        skipped: false,
        note: String::new(),
    }
}

pub fn diff_docs(
    base: &BaselineDoc,
    target: &BaselineDoc,
    target_id: &str,
    target_label: &str,
    compared_to_current: bool,
) -> BaselineDiffReport {
    let en = crate::i18n::is_en();
    let mut categories = Vec::new();
    let mut warnings: Vec<String> = Vec::new();
    for key in CATEGORY_KEYS {
        let base_failed = base.failed_categories.iter().any(|k| k == key);
        let target_failed = target.failed_categories.iter().any(|k| k == key);
        if base_failed || target_failed {
            let who = if base_failed && target_failed {
                if en { "baseline & comparison" } else { "baseline & pembanding" }
            } else if base_failed {
                if en { "baseline" } else { "baseline" }
            } else {
                if en { "comparison snapshot" } else { "snapshot pembanding" }
            };
            let note = if en {
                format!("Skipped — data for {} could not be collected.", who)
            } else {
                format!("Dilewati — data {} tidak berhasil dikumpulkan.", who)
            };
            warnings.push(format!("{}: {}", category_label(key, en), note));
            categories.push(CategoryDiff {
                key: key.to_string(),
                added: Vec::new(),
                removed: Vec::new(),
                changed: Vec::new(),
                skipped: true,
                note,
            });
            continue;
        }
        categories.push(compare_category(key, &base.categories, &target.categories));
    }

    let total_added: usize = categories.iter().map(|c| c.added.len()).sum();
    let total_removed: usize = categories.iter().map(|c| c.removed.len()).sum();
    let total_changed: usize = categories.iter().map(|c| c.changed.len()).sum();
    let skipped_categories = categories.iter().filter(|c| c.skipped).count();

    BaselineDiffReport {
        baseline_id: base.id.clone(),
        baseline_label: base.label.clone(),
        baseline_created_at: base.created_at.clone(),
        baseline_hostname: base.hostname.clone(),
        target_id: target_id.to_string(),
        target_label: target_label.to_string(),
        target_created_at: target.created_at.clone(),
        target_hostname: target.hostname.clone(),
        compared_to_current,
        generated_at: paths::utc_now_rfc3339(),
        has_drift: total_added + total_removed + total_changed > 0,
        total_added,
        total_removed,
        total_changed,
        skipped_categories,
        warnings,
        categories,
    }
}

pub fn diff_baseline(
    id: &str,
    target_id: Option<&str>,
    state: &Mutex<MonitorState>,
) -> Result<BaselineDiffReport, String> {
    let dir = paths::baselines_dir();
    let base = load_doc(&dir, id)?;
    let target_clean = target_id.map(str::trim).filter(|s| !s.is_empty());
    let (target_doc, tid, compared_to_current) = match target_clean {
        Some(tid) => {
            if tid == id {
                return Err(crate::i18n::tr(
                    "Baseline acuan dan pembanding tidak boleh sama",
                    "Baseline reference and comparison must be different",
                )
                .to_string());
            }
            (load_doc(&dir, tid)?, tid.to_string(), false)
        }
        None => (make_current_doc(state), "current".to_string(), true),
    };
    let target_label = if compared_to_current {
        crate::i18n::tr("Kondisi saat ini", "Current live state").to_string()
    } else {
        let label = target_doc.label.trim();
        if label.is_empty() {
            tid.clone()
        } else {
            format!("{label} ({tid})")
        }
    };
    Ok(diff_docs(&base, &target_doc, &tid, &target_label, compared_to_current))
}

fn tr<'a>(en: bool, id: &'a str, eng: &'a str) -> &'a str {
    if en {
        eng
    } else {
        id
    }
}

fn report_diff_html(report: &BaselineDiffReport, en: bool) -> String {
    let esc = paths::escape_html;
    let txt = |id: &'static str, eng: &'static str| tr(en, id, eng);
    let mut h = String::new();
    h.push_str("<!DOCTYPE html><html lang=\"");
    h.push_str(if en { "en" } else { "id" });
    h.push_str("\"><head><meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width, initial-scale=1\">");
    h.push_str("<title>SandiDesk — Baseline Drift Diff</title><style>");
    h.push_str(concat!(
        "*{box-sizing:border-box}body{margin:0;background:#f8fafc;color:#0f172a;font:13px/1.5 'Segoe UI',system-ui,sans-serif}",
        ".page{max-width:1040px;margin:0 auto;padding:28px 32px 40px}",
        "header{border-bottom:2px solid #0f172a;padding-bottom:12px;margin-bottom:18px}",
        "header h1{font-size:20px;margin:0 0 4px;letter-spacing:-.01em}",
        "header p{margin:0;color:#475569;font-size:12px}",
        ".meta{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:0;border:1px solid #cbd5e1;background:#fff;margin:16px 0}",
        ".meta div{padding:8px 12px;border-bottom:1px solid #e2e8f0}",
        ".meta span{display:block;font-size:10px;text-transform:uppercase;letter-spacing:.06em;color:#64748b}",
        ".badges{display:flex;gap:8px;flex-wrap:wrap;margin:12px 0 18px}",
        ".badge{font:600 11px/1 monospace;padding:6px 9px;border:1px solid #cbd5e1;background:#fff}",
        ".badge.add{color:#15803d;border-color:#86efac;background:#f0fdf4}",
        ".badge.rem{color:#b91c1c;border-color:#fca5a5;background:#fef2f2}",
        ".badge.chg{color:#b45309;border-color:#fcd34d;background:#fffbeb}",
        ".badge.ok{color:#475569}",
        "section{margin:18px 0;break-inside:avoid-page}",
        "h2{font-size:14px;margin:0 0 8px;padding-bottom:4px;border-bottom:1px solid #cbd5e1}",
        "h3{font-size:11px;text-transform:uppercase;letter-spacing:.06em;color:#475569;margin:10px 0 4px}",
        "table{width:100%;border-collapse:collapse;background:#fff;border:1px solid #cbd5e1;margin:4px 0 8px}",
        "th,td{text-align:left;vertical-align:top;padding:5px 8px;border-bottom:1px solid #e2e8f0;word-break:break-word}",
        "th{font-size:10px;text-transform:uppercase;letter-spacing:.05em;color:#475569;background:#f1f5f9}",
        "td.mono{font-family:Consolas,'Cascadia Mono',monospace;font-size:11.5px}",
        ".muted{color:#64748b;font-size:12px;margin:2px 0 8px}",
        ".note{border:1px solid #fcd34d;background:#fffbeb;padding:9px 12px;font-size:12px;margin:10px 0}",
        "footer{margin-top:26px;padding-top:10px;border-top:1px solid #cbd5e1;color:#64748b;font-size:11px}",
        "@media print{body{background:#fff}.page{max-width:none;padding:0}section{break-inside:auto}}",
    ));
    h.push_str(crate::reports::TEMPLATE_CSS);
    h.push_str("</style></head><body><div class=\"page\">");
    let report_tpl = crate::reports::load_template();
    h.push_str(&crate::reports::template_header_html(&report_tpl, en));
    h.push_str("<header><h1>SandiDesk - ");
    h.push_str(txt("Laporan Drift Baseline", "Baseline Drift Report"));
    h.push_str("</h1><p>");
    h.push_str(txt("Perbandingan snapshot konfigurasi sistem", "Configuration snapshot comparison"));
    h.push_str("</p></header>");

    h.push_str("<div class=\"meta\">");
    let meta_row = |label: &str, value: &str| {
        format!("<div><span>{}</span>{}</div>", esc(label), esc(value))
    };
    let base_label = if report.baseline_label.is_empty() {
        report.baseline_id.clone()
    } else {
        format!("{} ({})", report.baseline_label, report.baseline_id)
    };
    h.push_str(&meta_row(txt("Baseline acuan", "Reference baseline"), &base_label));
    h.push_str(&meta_row(
        txt("Waktu baseline", "Baseline timestamp"),
        &format!("{} · {}", report.baseline_created_at, report.baseline_hostname),
    ));
    h.push_str(&meta_row(txt("Pembanding", "Compared with"), &report.target_label));
    h.push_str(&meta_row(
        txt("Waktu pembanding", "Comparison timestamp"),
        &format!("{} · {}", report.target_created_at, report.target_hostname),
    ));
    h.push_str(&meta_row(txt("Dibuat", "Generated"), &report.generated_at));
    h.push_str(&meta_row(txt("Alat", "Tool"), &format!("SandiDesk v{}", env!("CARGO_PKG_VERSION"))));
    h.push_str("</div>");

    h.push_str("<div class=\"badges\">");
    h.push_str(&format!("<span class=\"badge {}\">{}: {}</span>", if report.total_added > 0 { "add" } else { "ok" }, txt("Ditambahkan", "Added"), report.total_added));
    h.push_str(&format!("<span class=\"badge {}\">{}: {}</span>", if report.total_removed > 0 { "rem" } else { "ok" }, txt("Dihapus", "Removed"), report.total_removed));
    h.push_str(&format!("<span class=\"badge {}\">{}: {}</span>", if report.total_changed > 0 { "chg" } else { "ok" }, txt("Berubah", "Changed"), report.total_changed));
    h.push_str(&format!(
        "<span class=\"badge {}\">{}</span>",
        if report.has_drift { "chg" } else { "ok" },
        if report.has_drift {
            txt("ADA DRIFT", "DRIFT DETECTED")
        } else {
            txt("TIDAK ADA DRIFT", "NO DRIFT")
        }
    ));
    if report.skipped_categories > 0 {
        h.push_str(&format!(
            "<span class=\"badge ok\">{}: {}</span>",
            txt("Kategori dilewati", "Skipped categories"),
            report.skipped_categories
        ));
    }
    h.push_str("</div>");

    if !report.warnings.is_empty() {
        h.push_str("<div class=\"note\"><strong>");
        h.push_str(txt("Peringatan pengumpulan data:", "Collection warnings:"));
        h.push_str("</strong><ul>");
        for w in &report.warnings {
            h.push_str(&format!("<li>{}</li>", esc(w)));
        }
        h.push_str("</ul></div>");
    }

    for c in &report.categories {
        h.push_str("<section><h2>");
        h.push_str(&esc(category_label(&c.key, en)));
        h.push_str("</h2>");
        if c.skipped {
            h.push_str(&format!("<p class=\"muted\">{}</p></section>", esc(&c.note)));
            continue;
        }
        if c.added.is_empty() && c.removed.is_empty() && c.changed.is_empty() {
            h.push_str(&format!("<p class=\"muted\">{}</p></section>", txt("Tidak ada perubahan.", "No changes.")));
            continue;
        }
        if !c.added.is_empty() {
            h.push_str(&format!("<h3>+ {} ({})</h3><table><thead><tr><th>{}</th><th>{}</th></tr></thead><tbody>", txt("Ditambahkan", "Added"), c.added.len(), txt("Kunci", "Key"), txt("Ringkasan", "Summary")));
            for it in &c.added {
                h.push_str(&format!("<tr><td class=\"mono\">{}</td><td>{}</td></tr>", esc(&it.key), esc(&it.summary)));
            }
            h.push_str("</tbody></table>");
        }
        if !c.removed.is_empty() {
            h.push_str(&format!("<h3>− {} ({})</h3><table><thead><tr><th>{}</th><th>{}</th></tr></thead><tbody>", txt("Dihapus", "Removed"), c.removed.len(), txt("Kunci", "Key"), txt("Ringkasan", "Summary")));
            for it in &c.removed {
                h.push_str(&format!("<tr><td class=\"mono\">{}</td><td>{}</td></tr>", esc(&it.key), esc(&it.summary)));
            }
            h.push_str("</tbody></table>");
        }
        if !c.changed.is_empty() {
            h.push_str(&format!("<h3>~ {} ({})</h3><table><thead><tr><th>{}</th><th>{}</th><th>{}</th><th>{}</th></tr></thead><tbody>", txt("Berubah", "Changed"), c.changed.len(), txt("Ringkasan", "Summary"), txt("Sebelum", "Before"), txt("Sesudah", "After"), txt("Kunci", "Key")));
            for it in &c.changed {
                h.push_str(&format!(
                    "<tr><td>{}</td><td class=\"mono\">{}</td><td class=\"mono\">{}</td><td class=\"mono\">{}</td></tr>",
                    esc(&it.summary), esc(&it.before), esc(&it.after), esc(&it.key)
                ));
            }
            h.push_str("</tbody></table>");
        }
        h.push_str("</section>");
    }

    h.push_str("<footer>SandiDesk v");
    h.push_str(env!("CARGO_PKG_VERSION"));
    h.push_str(" · ");
    h.push_str(txt("Laporan dibuat lokal tanpa telemetry.", "Report generated locally without telemetry."));
    h.push_str(&crate::reports::template_footer_html(&report_tpl));
    h.push_str("</footer></div></body></html>");
    h
}

pub fn export_baseline_diff(
    id: &str,
    target_id: Option<&str>,
    format: &str,
    state: &Mutex<MonitorState>,
) -> Result<String, String> {
    let report = diff_baseline(id, target_id, state)?;
    let fmt = format.trim().to_ascii_lowercase();
    if fmt != "html" && fmt != "json" {
        return Err(crate::i18n::tr(
            "Format ekspor tidak didukung (gunakan html atau json)",
            "Unsupported export format (use html or json)",
        )
        .to_string());
    }
    let dir = paths::reports_dir();
    fs::create_dir_all(&dir)
        .map_err(|e| localized_err("Gagal membuat folder laporan", "Failed to create reports folder", e))?;
    let path = paths::unique_file_path(
        &dir,
        &format!("SandiDesk-Baseline-Diff-{}-{}", report.baseline_id, paths::local_stamp()),
        &fmt,
    );
    let body = if fmt == "json" {
        serde_json::to_string_pretty(&report)
            .map_err(|e| localized_err("Gagal serialisasi laporan", "Failed to serialize report", e))?
    } else {
        report_diff_html(&report, crate::i18n::is_en())
    };
    fs::write(&path, body)
        .map_err(|e| localized_err("Gagal menulis laporan drift", "Failed to write drift report", e))?;
    Ok(path.to_string_lossy().into_owned())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::models::{
        FirewallRuleItem, InstalledApp, PowerPlanInfo, PrivacyTweakItem, ScheduledTaskItem,
        SecurityCheckItem, StartupItem,
    };

    fn base_doc() -> BaselineDoc {
        BaselineDoc {
            schema: BASELINE_SCHEMA,
            id: "b-20261226-100000".to_string(),
            label: "awal".to_string(),
            created_at: "2026-12-26T10:00:00Z".to_string(),
            app_version: "3.2.0".to_string(),
            hostname: "PC-1".to_string(),
            is_admin: true,
            warnings: vec![],
            failed_categories: vec![],
            categories: BaselineCategories {
                startup: vec![StartupItem {
                    id: "run:foo".to_string(),
                    name: "Foo".to_string(),
                    command: "\"C:\\foo.exe\"".to_string(),
                    location: "HKCU Run".to_string(),
                    scope: "user".to_string(),
                    can_delete: true,
                    impact: "Low".to_string(),
                    impact_reason: "test".to_string(),
                    enabled: true,
                    signature_status: "Valid".to_string(),
                    publisher: "Test Publisher".to_string(),
                }],
                scheduled_tasks: vec![ScheduledTaskItem {
                    name: "TaskA".to_string(),
                    task_path: "\\".to_string(),
                    state: "Ready".to_string(),
                    execute: "a.exe".to_string(),
                    arguments: "".to_string(),
                    author: "PC-1\\user".to_string(),
                }],
                hosts: HostsSnapshot {
                    path: "C:\\Windows\\System32\\drivers\\etc\\hosts".to_string(),
                    sha256: "abc".to_string(),
                    content: "0.0.0.0 ads.example.com\n".to_string(),
                    total_entries: 1,
                    suspicious_count: 0,
                },
                listening_ports: vec![PortSnapshot {
                    protocol: "TCP".to_string(),
                    local_port: "445".to_string(),
                    processes: vec!["System (4)".to_string()],
                    addresses: vec!["0.0.0.0:445".to_string()],
                }],
                firewall_rules: vec![FirewallRuleItem {
                    display_name: "SandiDesk Block - foo.exe".to_string(),
                    program: "C:\\foo.exe".to_string(),
                    direction: "Inbound".to_string(),
                    enabled: true,
                }],
                installed_apps: vec![InstalledApp {
                    name: "App".to_string(),
                    publisher: "Pub".to_string(),
                    version: "1.0".to_string(),
                    install_date: "20261201".to_string(),
                    size_kb: 100,
                    uninstall_string: "".to_string(),
                    install_location: "C:\\App".to_string(),
                }],
                privacy_tweaks: vec![PrivacyTweakItem {
                    id: "telemetry".to_string(),
                    title: "Telemetry".to_string(),
                    description: "".to_string(),
                    is_hardened: true,
                    status_label: "Hardened".to_string(),
                    category: "privacy".to_string(),
                }],
                power_plan: vec![PowerPlanInfo {
                    guid: "381b4222-f694-41f0-9685-ff5bb260df2e".to_string(),
                    name: "Balanced".to_string(),
                    is_active: true,
                    kind: "balanced".to_string(),
                }],
                security_checks: vec![SecurityCheckItem {
                    id: "firewall".to_string(),
                    title: "Firewall".to_string(),
                    status: "ok".to_string(),
                    summary: "aktif".to_string(),
                    detail: "".to_string(),
                }],
            },
        }
    }

    #[test]
    fn validates_baseline_ids() {
        assert!(valid_baseline_id("b-20261226-101010"));
        assert!(valid_baseline_id("b-20261226-101010-12"));
        assert!(!valid_baseline_id("b-2026122-101010"));
        assert!(!valid_baseline_id("b-20261226-101010-"));
        assert!(!valid_baseline_id("b-20261226-101010-abc"));
        assert!(!valid_baseline_id("../b-20261226-101010"));
    }

    #[test]
    fn identical_docs_produce_no_drift() {
        let base = base_doc();
        let report = diff_docs(&base, &base, "current", "Kondisi saat ini", true);
        assert!(!report.has_drift);
        assert_eq!(report.total_added + report.total_removed + report.total_changed, 0);
        assert_eq!(report.categories.len(), CATEGORY_KEYS.len());
        assert!(!report_diff_html(&report, false).is_empty());
    }

    #[test]
    fn detects_added_removed_and_changed_items() {
        let base = base_doc();
        let mut target = base.clone();
        target.categories.startup[0].command = "\"C:\\bar.exe\" --evil".to_string();
        target.categories.startup.push(StartupItem {
            id: "run:new".to_string(),
            name: "New".to_string(),
            command: "new.exe".to_string(),
            location: "HKCU Run".to_string(),
            scope: "user".to_string(),
            can_delete: true,
            impact: "Low".to_string(),
            impact_reason: "test".to_string(),
            enabled: true,
            signature_status: "NotSigned".to_string(),
            publisher: String::new(),
        });
        target.categories.scheduled_tasks.clear();
        target.categories.listening_ports.push(PortSnapshot {
            protocol: "TCP".to_string(),
            local_port: "3389".to_string(),
            processes: vec!["svchost.exe (1000)".to_string()],
            addresses: vec!["0.0.0.0:3389".to_string()],
        });
        target.categories.power_plan[0].guid = "8c5e7fda-e8bf-4a96-9a85-a6e23a8c635c".to_string();
        target.categories.power_plan[0].name = "High performance".to_string();
        target.categories.hosts.content = "0.0.0.1 ads.example.com\n".to_string();
        target.categories.hosts.sha256 = "def".to_string();

        let report = diff_docs(&base, &target, "b-20261226-110000", "kedua", false);
        assert!(report.has_drift);
        let cat = |key: &str| report.categories.iter().find(|c| c.key == key).unwrap();
        assert_eq!(cat("startup").added.len(), 1);
        assert_eq!(cat("startup").changed.len(), 1);
        assert_eq!(
            cat("startup").changed[0].before,
            "\"C:\\foo.exe\" | HKCU Run | user | enabled"
        );
        assert_eq!(cat("scheduledTasks").removed.len(), 1);
        assert_eq!(cat("listeningPorts").added.len(), 1);
        assert_eq!(cat("powerPlan").changed.len(), 1);
        assert_eq!(cat("hosts").changed.len(), 2); // hash + IP ads.example.com berubah
        let html = report_diff_html(&report, true);
        assert!(html.contains("DRIFT DETECTED"));
        assert!(html.contains("Scheduled Tasks"));
    }

    #[test]
    fn skips_categories_with_collection_failures() {
        let base = base_doc();
        let mut target = base.clone();
        target.failed_categories = vec!["scheduledTasks".to_string()];
        target.warnings = vec!["scheduledTasks: powershell blocked".to_string()];
        let report = diff_docs(&base, &target, "current", "Current live state", true);
        let cat = report.categories.iter().find(|c| c.key == "scheduledTasks").unwrap();
        assert!(cat.skipped);
        assert!(cat.removed.is_empty());
        assert_eq!(report.skipped_categories, 1);
        assert!(!report.has_drift);
    }

    #[test]
    fn lists_baselines_and_skips_corrupt_or_traversal_files() {
        let dir = std::env::temp_dir().join(format!("sandidesk-baseline-list-{}", std::process::id()));
        let _ = fs::remove_dir_all(&dir);
        fs::create_dir_all(&dir).unwrap();
        let doc = base_doc();
        fs::write(dir.join(format!("{}.json", doc.id)), serde_json::to_vec(&doc).unwrap()).unwrap();
        fs::write(dir.join("b-20261226-100001.json"), b"{not json").unwrap();
        fs::write(dir.join("notes.json"), b"{}").unwrap();
        let list = list_baselines_in(&dir);
        assert_eq!(list.len(), 1);
        assert_eq!(list[0].id, doc.id);
        assert_eq!(list[0].counts.startup, 1);
        assert_eq!(list[0].counts.listening_ports, 1);
        let _ = fs::remove_dir_all(&dir);
    }
}
