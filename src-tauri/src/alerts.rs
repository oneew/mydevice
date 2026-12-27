//! F5 - Custom Alert Rules.
//!
//! Aturan alert milik user (JSON di `%LOCALAPPDATA%\SandiDesk\alerts\rules.json`), dievaluasi di
//! loop latar belakang ringan (setiap 3 detik untuk metrik CPU/RAM/suhu/disk/baterai lewat cache),
//! sementara pemeriksaan stateful (proses baru dari Temp/Downloads, port listen baru, perubahan
//! hosts/startup, drift baseline) dijalankan worker terpisah setiap 15 detik. Tick 3 detik hanya
//! membaca cache + membandingkan ambang sehingga overhead jauh di bawah 1 ms.
//!
//! Aksi: toast in-app (event `mydevice://custom-alert`), catat Audit Trail, notifikasi Windows,
//! dan/atau bunyi singkat di frontend. Konfigurasi default MATI sampai user mengaktifkannya.

use crate::baseline;
use crate::i18n;
use crate::monitor::{self, MonitorState, TrayLiveMetric};
use crate::paths;
use crate::{audit_log, network_shield, security};
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::collections::{BTreeSet, HashMap, HashSet};
use std::fs;
use std::path::PathBuf;
use std::sync::{Arc, Mutex, OnceLock};
use std::time::{Duration, Instant};
use tauri::{AppHandle, Emitter};
use tauri_plugin_notification::NotificationExt;

pub const ALERTS_SCHEMA: u32 = 1;
pub const MAX_RULES: usize = 50;
pub const MAX_HISTORY_ENTRIES: usize = 500;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AlertHistoryEntry {
    pub ts: String,
    pub rule_id: String,
    pub rule_name: String,
    pub kind: String,
    pub severity: String,
    pub message: String,
}
pub const HEAVY_INTERVAL_SECS: u64 = 15;
pub const DRIFT_INTERVAL_SECS: u64 = 90;

pub const KINDS: &[&str] = &[
    "cpu",
    "ram",
    "temp",
    "diskFreeGb",
    "battery",
    "processFromTemp",
    "newListeningPort",
    "hostsChanged",
    "startupChanged",
    "baselineDrift",
];

fn default_true() -> bool {
    true
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", default)]
pub struct AlertActions {
    #[serde(default = "default_true")]
    pub toast: bool,
    #[serde(default = "default_true")]
    pub audit: bool,
    #[serde(default)]
    pub notify: bool,
    #[serde(default)]
    pub sound: bool,
}

impl Default for AlertActions {
    fn default() -> Self {
        Self {
            toast: true,
            audit: true,
            notify: false,
            sound: false,
        }
    }
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AlertRule {
    pub id: String,
    pub name: String,
    #[serde(default = "default_true")]
    pub enabled: bool,
    pub kind: String,
    #[serde(default)]
    pub threshold: Option<f64>,
    #[serde(default)]
    pub duration_secs: u64,
    #[serde(default)]
    pub cooldown_secs: u64,
    #[serde(default)]
    pub actions: AlertActions,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AlertRulesConfig {
    pub schema: u32,
    pub enabled: bool,
    pub rules: Vec<AlertRule>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AlertEvent {
    pub rule_id: String,
    pub rule_name: String,
    pub kind: String,
    pub severity: String,
    pub message: String,
    pub ts: String,
    pub toast: bool,
    pub sound: bool,
}

fn tr<'a>(en: bool, id: &'a str, eng: &'a str) -> &'a str {
    if en { eng } else { id }
}

fn rule(id: &str, name_id: &str, name_en: &str, kind: &str, threshold: Option<f64>, duration_secs: u64, cooldown_secs: u64) -> AlertRule {
    AlertRule {
        id: id.to_string(),
        name: {
            let en = i18n::is_en();
            tr(en, name_id, name_en).to_string()
        },
        enabled: true,
        kind: kind.to_string(),
        threshold,
        duration_secs,
        cooldown_secs,
        actions: AlertActions {
            toast: true,
            audit: true,
            notify: false,
            sound: false,
        },
    }
}

/// Preset aturan yang wajar untuk sandiman (bisa dipilih sebagian/diedit).
pub fn preset_rules() -> Vec<AlertRule> {
    vec![
        rule("cpu-high", "CPU tinggi berkelanjutan", "Sustained high CPU", "cpu", Some(95.0), 15, 300),
        rule("ram-high", "RAM hampir penuh", "RAM almost full", "ram", Some(90.0), 10, 300),
        rule("temp-high", "Suhu tinggi berkelanjutan", "Sustained high temperature", "temp", Some(85.0), 15, 300),
        rule("disk-low", "Ruang disk C menipis", "Low free space on C:", "diskFreeGb", Some(10.0), 0, 600),
        rule("battery-low", "Baterai lemah (tidak mengisi)", "Low battery (not charging)", "battery", Some(20.0), 0, 600),
        rule("process-temp", "Proses baru dari Temp/Downloads", "New process from Temp/Downloads", "processFromTemp", None, 0, 120),
        rule("new-port", "Port listen baru", "New listening port", "newListeningPort", None, 0, 120),
        rule("hosts-change", "File hosts berubah", "Hosts file changed", "hostsChanged", None, 0, 60),
        rule("startup-change", "Startup item berubah", "Startup items changed", "startupChanged", None, 0, 60),
        rule("baseline-drift", "Drift dari baseline terakhir", "Drift from latest baseline", "baselineDrift", None, 0, 600),
    ]
}

pub fn default_config() -> AlertRulesConfig {
    AlertRulesConfig {
        schema: ALERTS_SCHEMA,
        enabled: false,
        rules: preset_rules(),
    }
}

fn rules_path() -> PathBuf {
    paths::subdir("alerts").join("rules.json")
}

pub fn kind_is_numeric(kind: &str) -> bool {
    matches!(kind, "cpu" | "ram" | "temp" | "diskFreeGb" | "battery")
}

fn threshold_bounds(kind: &str) -> (f64, f64, f64) {
    // (min, max, default)
    match kind {
        "cpu" | "ram" => (0.0, 100.0, 90.0),
        "temp" => (0.0, 150.0, 85.0),
        "diskFreeGb" => (0.0, 100_000.0, 10.0),
        "battery" => (0.0, 100.0, 20.0),
        _ => (0.0, 0.0, 0.0),
    }
}

fn sanitize_id(raw: &str, index: usize, used: &mut HashSet<String>) -> String {
    let mut base: String = raw
        .trim()
        .to_ascii_lowercase()
        .chars()
        .map(|c| if c.is_whitespace() { '-' } else { c })
        .filter(|c| c.is_ascii_alphanumeric() || *c == '-' || *c == '_')
        .take(40)
        .collect();
    while base.starts_with('-') {
        base.remove(0);
    }
    while base.ends_with('-') {
        base.pop();
    }
    if base.is_empty() {
        base = format!("rule-{}", index + 1);
    }
    let mut candidate = base.clone();
    let mut n = 2;
    while used.contains(&candidate) {
        candidate = format!("{}-{}", base, n);
        n += 1;
    }
    used.insert(candidate.clone());
    candidate
}

/// Validasi + normalisasi konfigurasi aturan. Menolak kind tak dikenal.
pub fn sanitize_config(cfg: AlertRulesConfig) -> Result<AlertRulesConfig, String> {
    let en = i18n::is_en();
    if cfg.rules.len() > MAX_RULES {
        return Err(format!(
            "{} (maks {})",
            tr(en, "Terlalu banyak aturan", "Too many rules"),
            MAX_RULES
        ));
    }
    let mut used: HashSet<String> = HashSet::new();
    let mut out: Vec<AlertRule> = Vec::with_capacity(cfg.rules.len());
    for (idx, r) in cfg.rules.into_iter().enumerate() {
        let kind = r.kind.trim().to_string();
        if !KINDS.contains(&kind.as_str()) {
            return Err(format!(
                "{}: {}",
                tr(en, "Jenis aturan tidak dikenal", "Unknown rule kind"),
                paths::one_line(&kind, 40)
            ));
        }
        let name = {
            let n = paths::one_line(&r.name, 80);
            if n.is_empty() {
                kind.clone()
            } else {
                n
            }
        };
        let threshold = if kind_is_numeric(&kind) {
            let (lo, hi, def) = threshold_bounds(&kind);
            let v = r.threshold.filter(|v| v.is_finite()).unwrap_or(def);
            Some(v.clamp(lo, hi))
        } else {
            None
        };
        let duration_secs = r.duration_secs.min(3600);
        let cooldown_secs = if r.cooldown_secs == 0 {
            60
        } else {
            r.cooldown_secs.clamp(5, 86_400)
        };
        out.push(AlertRule {
            id: sanitize_id(&r.id, idx, &mut used),
            name,
            enabled: r.enabled,
            kind,
            threshold,
            duration_secs,
            cooldown_secs,
            actions: AlertActions {
                toast: r.actions.toast,
                audit: r.actions.audit,
                notify: r.actions.notify,
                sound: r.actions.sound,
            },
        });
    }
    Ok(AlertRulesConfig {
        schema: ALERTS_SCHEMA,
        enabled: cfg.enabled,
        rules: out,
    })
}

fn load_config_from_disk() -> AlertRulesConfig {
    match fs::read_to_string(rules_path()) {
        Ok(raw) => match serde_json::from_str::<AlertRulesConfig>(&raw) {
            Ok(cfg) => sanitize_config(cfg).unwrap_or_else(|_| default_config()),
            Err(_) => default_config(),
        },
        Err(_) => default_config(),
    }
}

// ---------------------------------------------------------------------------
// Runtime evaluasi
// ---------------------------------------------------------------------------

#[derive(Default)]
struct RuleRuntime {
    since: Option<Instant>,
    last_fired: Option<Instant>,
    temp_seen: Option<HashSet<String>>,
    last_ports: Option<BTreeSet<String>>,
    last_hosts_hash: Option<String>,
    last_startup_hash: Option<String>,
    last_drift_check: Option<Instant>,
}

#[derive(Default, Clone)]
struct HeavyMetrics {
    disk_c_free_gb: Option<f64>,
    battery_percent: Option<f64>, // hanya diisi saat baterai tidak mengisi daya
}

struct PendingEvent {
    rule: AlertRule,
    message: String,
}

struct AlertCache {
    config: AlertRulesConfig,
    runtime: HashMap<String, RuleRuntime>,
    heavy: HeavyMetrics,
    pending: Vec<PendingEvent>,
}

static CACHE: OnceLock<Mutex<AlertCache>> = OnceLock::new();

fn cache() -> &'static Mutex<AlertCache> {
    CACHE.get_or_init(|| {
        Mutex::new(AlertCache {
            config: load_config_from_disk(),
            runtime: HashMap::new(),
            heavy: HeavyMetrics::default(),
            pending: Vec::new(),
        })
    })
}

pub fn get_alert_rules() -> AlertRulesConfig {
    match cache().lock() {
        Ok(g) => g.config.clone(),
        Err(_) => default_config(),
    }
}

pub fn get_alert_presets() -> Vec<AlertRule> {
    preset_rules()
}

pub fn save_alert_rules(cfg: AlertRulesConfig) -> Result<AlertRulesConfig, String> {
    let clean = sanitize_config(cfg)?;
    let dir = paths::subdir("alerts");
    fs::create_dir_all(&dir)
        .map_err(|e| i18n::err("Gagal membuat folder aturan alert", "Failed to create alert rules folder", e))?;
    let body = serde_json::to_string_pretty(&clean)
        .map_err(|e| i18n::err("Gagal serialisasi aturan alert", "Failed to serialize alert rules", e))?;
    fs::write(rules_path(), body)
        .map_err(|e| i18n::err("Gagal menyimpan aturan alert", "Failed to save alert rules", e))?;
    if let Ok(mut g) = cache().lock() {
        g.config = clean.clone();
        g.runtime.clear();
        g.heavy = HeavyMetrics::default();
        g.pending.clear();
    }
    Ok(clean)
}

fn sha256_hex(bytes: &[u8]) -> String {
    hex::encode(Sha256::digest(bytes))
}

fn cooldown_ok(last_fired: Option<Instant>, cooldown_secs: u64, now: Instant) -> bool {
    match last_fired {
        Some(t) => now.duration_since(t) >= Duration::from_secs(cooldown_secs),
        None => true,
    }
}

/// Cek apakah nilai memenuhi ambang (CPU/RAM/suhu: >= ; disk bebas/baterai: <=).
fn condition_met(kind: &str, value: f64, threshold: f64) -> bool {
    if !value.is_finite() || !threshold.is_finite() {
        return false;
    }
    match kind {
        "diskFreeGb" | "battery" => value <= threshold,
        _ => value >= threshold,
    }
}

/// Evaluasi "bertahan selama duration_secs" lalu cooldown. Mengembalikan true bila harus fire.
/// Me-reset timer saat kondisi tidak lagi terpenuhi atau setelah fire.
fn sustained_fire(rt: &mut RuleRuntime, cond: bool, duration_secs: u64, cooldown_secs: u64, now: Instant) -> bool {
    if !cond {
        rt.since = None;
        return false;
    }
    let start = *rt.since.get_or_insert(now);
    if now.duration_since(start) < Duration::from_secs(duration_secs) {
        return false;
    }
    if !cooldown_ok(rt.last_fired, cooldown_secs, now) {
        return false;
    }
    rt.last_fired = Some(now);
    rt.since = None;
    true
}

fn emit_event(app: &AppHandle, ev: &PendingEvent) {
    let en = i18n::is_en();
    let event = AlertEvent {
        rule_id: ev.rule.id.clone(),
        rule_name: ev.rule.name.clone(),
        kind: ev.rule.kind.clone(),
        severity: "warning".to_string(),
        message: ev.message.clone(),
        ts: paths::utc_now_rfc3339(),
        toast: ev.rule.actions.toast,
        sound: ev.rule.actions.sound,
    };
    append_history_to(
        &history_path(),
        &AlertHistoryEntry {
            ts: event.ts.clone(),
            rule_id: event.rule_id.clone(),
            rule_name: event.rule_name.clone(),
            kind: event.kind.clone(),
            severity: event.severity.clone(),
            message: event.message.clone(),
        },
    );
    if ev.rule.actions.toast || ev.rule.actions.sound {
        let _ = app.emit("mydevice://custom-alert", &event);
    }
    if ev.rule.actions.audit {
        audit_log::record(
            "alert.trigger",
            &ev.rule.id,
            &format!(
                "rule={}; kind={}; detail={}",
                paths::one_line(&ev.rule.name, 80),
                ev.rule.kind,
                paths::one_line(&ev.message, 200)
            ),
            "ok",
        );
    }
    if ev.rule.actions.notify {
        let title = format!(
            "{}: {}",
            tr(en, "Peringatan SandiDesk", "SandiDesk Alert"),
            paths::one_line(&ev.rule.name, 80)
        );
        let _ = app
            .notification()
            .builder()
            .title(title)
            .body(paths::one_line(&ev.message, 220))
            .show();
    }
}

// ---------------------------------------------------------------------------
// Riwayat alert (Notification Center) - JSONL di alerts\events.jsonl
// ---------------------------------------------------------------------------

fn history_path() -> PathBuf {
    paths::subdir("alerts").join("events.jsonl")
}

fn read_history_from(path: &std::path::Path, limit: usize) -> Vec<AlertHistoryEntry> {
    let Ok(raw) = fs::read_to_string(path) else {
        return Vec::new();
    };
    let mut out: Vec<AlertHistoryEntry> = raw
        .lines()
        .filter(|l| !l.trim().is_empty())
        .filter_map(|l| serde_json::from_str::<AlertHistoryEntry>(l).ok())
        .collect();
    if out.len() > limit {
        let skip = out.len() - limit;
        out.drain(..skip);
    }
    out.reverse();
    out
}

fn append_history_to(path: &std::path::Path, entry: &AlertHistoryEntry) {
    let Some(parent) = path.parent() else {
        return;
    };
    if fs::create_dir_all(parent).is_err() {
        return;
    }
    let Ok(line) = serde_json::to_string(entry) else {
        return;
    };
    let existing = fs::read_to_string(path).unwrap_or_default();
    let count = existing.lines().filter(|l| !l.trim().is_empty()).count();
    let body = if count >= MAX_HISTORY_ENTRIES {
        let mut lines: Vec<&str> = existing.lines().filter(|l| !l.trim().is_empty()).collect();
        let keep_from = (lines.len() + 1).saturating_sub(MAX_HISTORY_ENTRIES);
        let mut trimmed = lines.split_off(keep_from).join("\n");
        if !trimmed.is_empty() {
            trimmed.push('\n');
        }
        trimmed.push_str(&line);
        trimmed.push('\n');
        trimmed
    } else {
        let mut body = existing;
        if !body.is_empty() && !body.ends_with('\n') {
            body.push('\n');
        }
        body.push_str(&line);
        body.push('\n');
        body
    };
    let _ = fs::write(path, body);
}

/// Riwayat alert terbaru lebih dulu (maks 500 tersimpan, default 200 dikembalikan).
pub fn get_history(limit: Option<u32>) -> Vec<AlertHistoryEntry> {
    let lim = limit
        .unwrap_or(200)
        .clamp(1, MAX_HISTORY_ENTRIES as u32) as usize;
    read_history_from(&history_path(), lim)
}

pub fn clear_history() -> Result<(), String> {
    let path = history_path();
    if path.exists() {
        fs::remove_file(&path).map_err(|e| {
            i18n::err("Gagal menghapus riwayat alert", "Failed to clear alert history", e)
        })?;
    }
    Ok(())
}

fn numeric_message(en: bool, kind: &str, value: f64, threshold: f64, duration_secs: u64) -> String {
    let unit = match kind {
        "cpu" | "ram" => "%",
        "temp" => " C",
        "diskFreeGb" => " GB",
        "battery" => "%",
        _ => "",
    };
    let dur = if duration_secs > 0 {
        format!(", {} {} dtk", tr(en, "bertahan", "held"), duration_secs)
    } else {
        String::new()
    };
    match kind {
        "cpu" => format!("CPU {:.0}{} ({} {:.0}{}{})", value, unit, tr(en, "ambang", "threshold"), threshold, unit, dur),
        "ram" => format!("RAM {:.0}{} ({} {:.0}{}{})", value, unit, tr(en, "ambang", "threshold"), threshold, unit, dur),
        "temp" => format!("{} {:.0}{} ({} {:.0}{}{})", tr(en, "Suhu", "Temperature"), value, unit, tr(en, "ambang", "threshold"), threshold, unit, dur),
        "diskFreeGb" => format!("{} C: {:.1}{} ({} {:.0}{})", tr(en, "Sisa ruang", "Free space"), value, unit, tr(en, "ambang", "threshold"), threshold, unit),
        "battery" => format!("{} {:.0}{} ({} {:.0}{})", tr(en, "Baterai", "Battery"), value, unit, tr(en, "ambang", "threshold"), threshold, unit),
        _ => format!("{}: {:.1}", kind, value),
    }
}

fn collect_temp_processes(state: &Mutex<MonitorState>) -> HashMap<String, String> {
    let mut out = HashMap::new();
    if let Ok(procs) = monitor::list_processes(state) {
        for p in procs {
            let lower = p.exe_path.to_lowercase();
            if lower.is_empty() {
                continue;
            }
            let suspicious_dir = lower.contains("\\appdata\\local\\temp\\")
                || lower.contains("\\windows\\temp\\")
                || lower.contains("\\users\\public\\")
                || lower.contains("\\downloads\\");
            if suspicious_dir {
                out.entry(lower).or_insert(p.exe_path);
            }
        }
    }
    out
}

fn collect_listening_ports(state: &Mutex<MonitorState>) -> BTreeSet<String> {
    let mut set = BTreeSet::new();
    if let Ok(conns) = security::list_network_connections(state) {
        for c in conns {
            let proto = c.protocol.trim().to_ascii_uppercase();
            let st = c.state.to_ascii_uppercase();
            let listening = st.contains("LISTEN") || proto.starts_with("UDP");
            if listening && !c.local_port.trim().is_empty() {
                let key = format!("{}:{}", proto, c.local_port.trim());
                set.insert(key);
            }
        }
    }
    set
}

fn hosts_hash() -> Option<String> {
    let path = network_shield::resolve_hosts_path();
    fs::read(&path).ok().map(|b| sha256_hex(&b))
}

fn startup_hash() -> String {
    let mut parts: Vec<String> = security::list_startup_items()
        .into_iter()
        .map(|s| format!("{}|{}|{}", s.id, s.command, if s.enabled { "on" } else { "off" }))
        .collect();
    parts.sort();
    sha256_hex(parts.join("\n").as_bytes())
}

fn latest_baseline_id() -> Option<String> {
    baseline::list_baselines()
        .into_iter()
        .max_by(|a, b| a.created_at.cmp(&b.created_at))
        .map(|b| b.id)
}

struct HeavyInputs {
    snapshot_ok: bool,
    disk_c_free_gb: Option<f64>,
    battery_percent: Option<f64>,
    temp_procs: Option<HashMap<String, String>>,
    listening: Option<BTreeSet<String>>,
    hosts_now: Option<String>,
    startup_now: Option<String>,
    drift: Option<(String, usize, usize, usize, bool)>,
}

/// Worker latar belakang: pemeriksaan stateful tiap 15 detik. Tidak berjalan di loop 3 detik.
pub fn run_heavy_worker(state: Arc<Mutex<MonitorState>>) {
    std::thread::sleep(Duration::from_secs(5));
    loop {
        heavy_tick(&state);
        std::thread::sleep(Duration::from_secs(HEAVY_INTERVAL_SECS));
    }
}

fn heavy_tick(state: &Mutex<MonitorState>) {
    // Tahap 1: tentukan kebutuhan berdasarkan aturan aktif (lock singkat).
    let need = {
        let Ok(g) = cache().lock() else { return };
        if !g.config.enabled {
            return;
        }
        let enabled = || g.config.rules.iter().filter(|r| r.enabled);
        let any_kind = |kinds: &[&str]| enabled().any(|r| kinds.contains(&r.kind.as_str()));
        let need_snapshot = any_kind(&["diskFreeGb", "battery"]);
        let need_drift = enabled().any(|r| {
            if r.kind != "baselineDrift" {
                return false;
            }
            match g.runtime.get(&r.id).and_then(|rt| rt.last_drift_check) {
                Some(t) => t.elapsed() >= Duration::from_secs(DRIFT_INTERVAL_SECS),
                None => true,
            }
        });
        (
            need_snapshot,
            any_kind(&["processFromTemp"]),
            any_kind(&["newListeningPort"]),
            any_kind(&["hostsChanged"]),
            any_kind(&["startupChanged"]),
            need_drift,
        )
    };
    let (need_snapshot, need_temp, need_ports, need_hosts, need_startup, need_drift) = need;
    if !(need_snapshot || need_temp || need_ports || need_hosts || need_startup || need_drift) {
        return;
    }

    // Tahap 2: pengumpulan data berat di luar lock cache.
    let mut inputs = HeavyInputs {
        snapshot_ok: false,
        disk_c_free_gb: None,
        battery_percent: None,
        temp_procs: None,
        listening: None,
        hosts_now: None,
        startup_now: None,
        drift: None,
    };
    if need_snapshot {
        if let Ok(snap) = monitor::capture_snapshot(state) {
            inputs.snapshot_ok = true;
            inputs.disk_c_free_gb = snap
                .disks
                .iter()
                .find(|d| d.mount_point.to_uppercase().starts_with("C:"))
                .map(|d| d.available_space as f64 / 1_073_741_824.0);
            inputs.battery_percent = snap
                .battery
                .as_ref()
                .filter(|b| !b.is_charging)
                .map(|b| b.percent as f64);
        }
    }
    if need_temp {
        inputs.temp_procs = Some(collect_temp_processes(state));
    }
    if need_ports {
        inputs.listening = Some(collect_listening_ports(state));
    }
    if need_hosts {
        inputs.hosts_now = hosts_hash();
    }
    if need_startup {
        inputs.startup_now = Some(startup_hash());
    }
    if need_drift {
        if let Some(id) = latest_baseline_id() {
            if let Ok(report) = baseline::diff_baseline(&id, None, state) {
                inputs.drift = Some((
                    report.baseline_id.clone(),
                    report.total_added,
                    report.total_removed,
                    report.total_changed,
                    report.has_drift,
                ));
            }
        }
    }

    // Tahap 3: evaluasi aturan stateful (lock singkat).
    let Ok(mut g) = cache().lock() else { return };
    if !g.config.enabled {
        return;
    }
    let now = Instant::now();
    let en = i18n::is_en();
    let rules: Vec<AlertRule> = g.config.rules.iter().filter(|r| r.enabled).cloned().collect();

    if inputs.snapshot_ok {
        g.heavy = HeavyMetrics {
            disk_c_free_gb: inputs.disk_c_free_gb,
            battery_percent: inputs.battery_percent,
        };
    }

    let mut fired: Vec<PendingEvent> = Vec::new();
    for r in &rules {
        let rt = g.runtime.entry(r.id.clone()).or_default();
        match r.kind.as_str() {
            "processFromTemp" => {
                let Some(map) = inputs.temp_procs.as_ref() else { continue };
                let keys: HashSet<String> = map.keys().cloned().collect();
                match rt.temp_seen.as_mut() {
                    None => rt.temp_seen = Some(keys),
                    Some(seen) => {
                        let mut new_keys: Vec<&String> = keys.difference(seen).collect();
                        new_keys.sort();
                        if new_keys.len() > 8 {
                            new_keys.truncate(8);
                        }
                        let fresh: Vec<String> = new_keys.iter().filter_map(|k| map.get(*k).cloned()).collect();
                        *seen = keys;
                        if !fresh.is_empty() && cooldown_ok(rt.last_fired, r.cooldown_secs, now) {
                            rt.last_fired = Some(now);
                            let shown: Vec<String> = fresh.iter().take(3).cloned().collect();
                            let more = if fresh.len() > 3 {
                                format!(" (+{})", fresh.len() - 3)
                            } else {
                                String::new()
                            };
                            fired.push(PendingEvent {
                                rule: r.clone(),
                                message: format!(
                                    "{}: {}{}",
                                    tr(en, "Proses baru dari folder Temp/Downloads", "New process from Temp/Downloads"),
                                    shown.join(", "),
                                    more
                                ),
                            });
                        }
                    }
                }
            }
            "newListeningPort" => {
                let Some(cur) = inputs.listening.as_ref() else { continue };
                match rt.last_ports.as_mut() {
                    None => rt.last_ports = Some(cur.clone()),
                    Some(prev) => {
                        let new_ports: Vec<String> = cur.difference(prev).cloned().collect();
                        *prev = cur.clone();
                        if !new_ports.is_empty() && cooldown_ok(rt.last_fired, r.cooldown_secs, now) {
                            rt.last_fired = Some(now);
                            fired.push(PendingEvent {
                                rule: r.clone(),
                                message: format!(
                                    "{}: {}",
                                    tr(en, "Port listening baru", "New listening port"),
                                    new_ports.join(", ")
                                ),
                            });
                        }
                    }
                }
            }
            "hostsChanged" => {
                let Some(cur) = inputs.hosts_now.as_ref() else { continue };
                match rt.last_hosts_hash.as_ref() {
                    None => rt.last_hosts_hash = Some(cur.clone()),
                    Some(prev) if prev != cur => {
                        let prev_short: String = prev.chars().take(8).collect();
                        let cur_short: String = cur.chars().take(8).collect();
                        rt.last_hosts_hash = Some(cur.clone());
                        if cooldown_ok(rt.last_fired, r.cooldown_secs, now) {
                            rt.last_fired = Some(now);
                            fired.push(PendingEvent {
                                rule: r.clone(),
                                message: format!(
                                    "{} ({} -> {})",
                                    tr(en, "File hosts berubah", "Hosts file changed"),
                                    prev_short,
                                    cur_short
                                ),
                            });
                        }
                    }
                    _ => {}
                }
            }
            "startupChanged" => {
                let Some(cur) = inputs.startup_now.as_ref() else { continue };
                match rt.last_startup_hash.as_ref() {
                    None => rt.last_startup_hash = Some(cur.clone()),
                    Some(prev) if prev != cur => {
                        let prev_short: String = prev.chars().take(8).collect();
                        let cur_short: String = cur.chars().take(8).collect();
                        rt.last_startup_hash = Some(cur.clone());
                        if cooldown_ok(rt.last_fired, r.cooldown_secs, now) {
                            rt.last_fired = Some(now);
                            fired.push(PendingEvent {
                                rule: r.clone(),
                                message: format!(
                                    "{} ({} -> {})",
                                    tr(en, "Startup item berubah", "Startup items changed"),
                                    prev_short,
                                    cur_short
                                ),
                            });
                        }
                    }
                    _ => {}
                }
            }
            "baselineDrift" => {
                if !need_drift {
                    continue;
                }
                // Tandai sudah dicek walau baseline belum ada / diff gagal agar tidak mencoba tiap tick.
                let due = rt
                    .last_drift_check
                    .map(|t| now.duration_since(t) >= Duration::from_secs(DRIFT_INTERVAL_SECS))
                    .unwrap_or(true);
                if !due {
                    continue;
                }
                rt.last_drift_check = Some(now);
                let Some((id, added, removed, changed, has_drift)) = inputs.drift.as_ref() else { continue };
                if *has_drift && cooldown_ok(rt.last_fired, r.cooldown_secs, now) {
                    rt.last_fired = Some(now);
                    fired.push(PendingEvent {
                        rule: r.clone(),
                        message: format!(
                            "{} {}: +{} / -{} / ~{}",
                            tr(en, "Drift dari baseline", "Drift from baseline"),
                            id,
                            added,
                            removed,
                            changed
                        ),
                    });
                }
            }
            _ => {}
        }
    }
    g.pending.extend(fired);
}

/// Dipanggil dari loop latar belakang setiap 3 detik (setelah metrik tray diambil).
/// Hanya membandingkan ambang numerik terhadap cache + menguras antrean event: overhead << 1 ms.
pub fn evaluate_tick(app: &AppHandle, metric: &TrayLiveMetric) {
    let mut to_emit: Vec<PendingEvent> = Vec::new();
    {
        let Ok(mut g) = cache().lock() else {
            return;
        };
        if !g.config.enabled {
            return;
        }
        let now = Instant::now();
        let en = i18n::is_en();
        let rules: Vec<AlertRule> = g.config.rules.iter().filter(|r| r.enabled).cloned().collect();
        let heavy = g.heavy.clone();

        for r in &rules {
            let (value, threshold_opt) = match r.kind.as_str() {
                "cpu" => (Some(metric.cpu_percent as f64), r.threshold),
                "ram" => (Some(metric.ram_percent as f64), r.threshold),
                "temp" => (metric.primary_temp_c.map(|t| t as f64), r.threshold),
                "diskFreeGb" => (heavy.disk_c_free_gb, r.threshold),
                "battery" => (heavy.battery_percent, r.threshold),
                _ => continue,
            };
            // Nilai belum tersedia (mis. sensor suhu tidak ada, snapshot belum selesai): jangan reset timer.
            let Some(v) = value else { continue };
            let threshold = threshold_opt.unwrap_or(90.0);
            let cond = condition_met(&r.kind, v, threshold);
            let rt = g.runtime.entry(r.id.clone()).or_default();
            if sustained_fire(rt, cond, r.duration_secs, r.cooldown_secs, now) {
                to_emit.push(PendingEvent {
                    rule: r.clone(),
                    message: numeric_message(en, &r.kind, v, threshold, r.duration_secs),
                });
            }
        }

        if !g.pending.is_empty() {
            to_emit.append(&mut g.pending);
        }
    }
    for ev in &to_emit {
        emit_event(app, ev);
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn condition_semantics() {
        assert!(condition_met("cpu", 95.0, 95.0));
        assert!(!condition_met("cpu", 94.9, 95.0));
        assert!(condition_met("diskFreeGb", 5.0, 10.0));
        assert!(!condition_met("diskFreeGb", 11.0, 10.0));
        assert!(!condition_met("ram", f64::NAN, 90.0));
    }

    #[test]
    fn sustained_requires_duration_and_cooldown() {
        let mut rt = RuleRuntime::default();
        let t0 = Instant::now();
        assert!(!sustained_fire(&mut rt, true, 10, 60, t0));
        assert!(!sustained_fire(&mut rt, true, 10, 60, t0 + Duration::from_secs(5)));
        assert!(sustained_fire(&mut rt, true, 10, 60, t0 + Duration::from_secs(10)));
        // Setelah fire, timer reset; perlu durasi 10 dtk lagi sejak evaluasi berikutnya.
        assert!(!sustained_fire(&mut rt, true, 10, 60, t0 + Duration::from_secs(11)));
        assert!(!sustained_fire(&mut rt, true, 10, 60, t0 + Duration::from_secs(20)));
        // Sudah bertahan 10 dtk (sejak t0+11) tetapi cooldown 60 dtk sejak fire t0+10 belum lewat.
        assert!(!sustained_fire(&mut rt, true, 10, 60, t0 + Duration::from_secs(21)));
        // t0+70: cooldown lewat dan durasi terpenuhi -> fire, timer reset lagi.
        assert!(sustained_fire(&mut rt, true, 10, 60, t0 + Duration::from_secs(70)));
        assert!(!sustained_fire(&mut rt, true, 10, 60, t0 + Duration::from_secs(71)));
    }

    #[test]
    fn condition_false_resets_timer() {
        let mut rt = RuleRuntime::default();
        let t0 = Instant::now();
        assert!(!sustained_fire(&mut rt, true, 10, 60, t0));
        assert!(!sustained_fire(&mut rt, false, 10, 60, t0 + Duration::from_secs(6)));
        assert!(!sustained_fire(&mut rt, true, 10, 60, t0 + Duration::from_secs(7)));
        assert!(sustained_fire(&mut rt, true, 10, 60, t0 + Duration::from_secs(17)));
    }

    #[test]
    fn sanitize_clamps_and_dedupes() {
        let cfg = AlertRulesConfig {
            schema: 0,
            enabled: true,
            rules: vec![
                AlertRule {
                    id: "CPU High!".into(),
                    name: "  ".into(),
                    enabled: true,
                    kind: "cpu".into(),
                    threshold: Some(999.0),
                    duration_secs: 99_999,
                    cooldown_secs: 0,
                    actions: AlertActions::default(),
                },
                AlertRule {
                    id: "cpu-high".into(),
                    name: "dup".into(),
                    enabled: false,
                    kind: "hostsChanged".into(),
                    threshold: Some(5.0),
                    duration_secs: 0,
                    cooldown_secs: 1,
                    actions: AlertActions::default(),
                },
            ],
        };
        let clean = sanitize_config(cfg).unwrap();
        assert_eq!(clean.schema, ALERTS_SCHEMA);
        assert_eq!(clean.rules[0].id, "cpu-high");
        assert_eq!(clean.rules[0].name, "cpu");
        assert_eq!(clean.rules[0].threshold, Some(100.0));
        assert_eq!(clean.rules[0].duration_secs, 3600);
        assert_eq!(clean.rules[0].cooldown_secs, 60);
        assert_eq!(clean.rules[1].id, "cpu-high-2");
        assert_eq!(clean.rules[1].threshold, None);
        assert_eq!(clean.rules[1].cooldown_secs, 5);
    }

    #[test]
    fn rejects_unknown_kind() {
        let cfg = AlertRulesConfig {
            schema: 1,
            enabled: true,
            rules: vec![AlertRule {
                id: "x".into(),
                name: "x".into(),
                enabled: true,
                kind: "rm-rf".into(),
                threshold: None,
                duration_secs: 0,
                cooldown_secs: 60,
                actions: AlertActions::default(),
            }],
        };
        assert!(sanitize_config(cfg).is_err());
    }

    #[test]
    fn presets_are_valid_and_unique() {
        let cfg = AlertRulesConfig {
            schema: 1,
            enabled: false,
            rules: preset_rules(),
        };
        let clean = sanitize_config(cfg).unwrap();
        let ids: HashSet<String> = clean.rules.iter().map(|r| r.id.clone()).collect();
        assert_eq!(ids.len(), clean.rules.len());
        assert!(clean.rules.len() >= 8);
        for r in &clean.rules {
            assert!(!r.name.trim().is_empty());
        }
    }

    #[test]
    fn cooldown_check_works() {
        let t0 = Instant::now();
        assert!(cooldown_ok(None, 60, t0));
        assert!(!cooldown_ok(Some(t0), 60, t0 + Duration::from_secs(30)));
        assert!(cooldown_ok(Some(t0), 60, t0 + Duration::from_secs(60)));
    }

    #[test]
    fn history_append_read_and_trim() {
        let dir = std::env::temp_dir().join(format!(
            "sandidesk-alert-history-test-{}-{}",
            std::process::id(),
            std::time::SystemTime::now()
                .duration_since(std::time::UNIX_EPOCH)
                .unwrap()
                .as_nanos()
        ));
        let path = dir.join("events.jsonl");
        let make = |i: usize| AlertHistoryEntry {
            ts: format!("2026-12-27T00:00:{:02}Z", i % 60),
            rule_id: format!("rule-{i}"),
            rule_name: format!("Rule {i}"),
            kind: "cpu".into(),
            severity: "warning".into(),
            message: format!("msg {i}"),
        };
        for i in 0..(MAX_HISTORY_ENTRIES + 5) {
            append_history_to(&path, &make(i));
        }
        let all = read_history_from(&path, MAX_HISTORY_ENTRIES);
        assert_eq!(all.len(), MAX_HISTORY_ENTRIES);
        assert_eq!(all[0].rule_id, format!("rule-{}", MAX_HISTORY_ENTRIES + 4));
        let latest5 = read_history_from(&path, 5);
        assert_eq!(latest5.len(), 5);
        assert_eq!(latest5[0].rule_id, format!("rule-{}", MAX_HISTORY_ENTRIES + 4));
        let _ = fs::remove_dir_all(&dir);
    }
}
