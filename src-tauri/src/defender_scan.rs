//! Pemindaian Windows Defender dengan status, hasil, dan riwayat.
//!
//! Semua pemindaian dijalankan langsung lewat `MpCmdRun.exe` (tanpa interpolasi
//! shell/PowerShell untuk path pengguna). Path target divalidasi ketat: hanya
//! path absolut lokal (`C:\...`), tanpa wildcard, control char, maupun UNC.
//! Riwayat disimpan di `%LOCALAPPDATA%\SandiDesk\scan\history.json` (maks 30).

use crate::i18n::tr;
use crate::paths;
use chrono::Local;
use serde::{Deserialize, Serialize};
use std::fs;
use std::io::{BufRead, BufReader, Read};
use std::path::{Component, Path, PathBuf};
use std::process::{Child, Command, Stdio};
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{Mutex, OnceLock};
use std::time::UNIX_EPOCH;

#[cfg(windows)]
use std::os::windows::process::CommandExt;

#[cfg(windows)]
const CREATE_NO_WINDOW: u32 = 0x0800_0000;

const MAX_OUTPUT_LINES: usize = 60;
const MAX_HISTORY: usize = 30;
const MAX_HISTORY_FILE_BYTES: u64 = 512 * 1024;
const MAX_TARGET_LEN: usize = 512;
const SENTINEL_AGE_DAYS: i64 = 3650;

static SCAN_ID_COUNTER: AtomicU64 = AtomicU64::new(1);

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct DefenderScanState {
    pub running: bool,
    pub scan_type: String,
    pub target: Option<String>,
    pub started_at: Option<String>,
    pub finished_at: Option<String>,
    pub exit_code: Option<i32>,
    pub outcome: String,
    pub message: String,
    pub output: Vec<String>,
}

impl Default for DefenderScanState {
    fn default() -> Self {
        Self {
            running: false,
            scan_type: "quick".into(),
            target: None,
            started_at: None,
            finished_at: None,
            exit_code: None,
            outcome: "idle".into(),
            message: tr(
                "Belum ada pemindaian yang dijalankan.",
                "No scan has been run yet.",
            )
            .into(),
            output: Vec::new(),
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct DefenderScanHistoryEntry {
    pub id: String,
    pub scan_type: String,
    pub target: Option<String>,
    pub started_at: String,
    pub finished_at: Option<String>,
    pub exit_code: Option<i32>,
    pub outcome: String,
    pub message: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct DefenderThreat {
    #[serde(default)]
    pub threat_id: String,
    #[serde(default)]
    pub threat: String,
    #[serde(default)]
    pub initial_detection_time: Option<String>,
    #[serde(default)]
    pub action_success: bool,
    #[serde(default, deserialize_with = "de_vec_or_single")]
    pub resources: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct DefenderStatus {
    pub available: bool,
    pub am_service_enabled: bool,
    pub antivirus_enabled: bool,
    pub real_time_protection_enabled: bool,
    pub tamper_protected: bool,
    pub engine_version: String,
    pub signature_version: String,
    pub signature_age_days: Option<i64>,
    pub last_quick_scan: Option<String>,
    pub last_full_scan: Option<String>,
    pub quick_scan_age_days: Option<i64>,
    pub full_scan_age_days: Option<i64>,
    pub threat_count: usize,
    pub threats: Vec<DefenderThreat>,
    pub message: String,
}

impl Default for DefenderStatus {
    fn default() -> Self {
        Self {
            available: false,
            am_service_enabled: false,
            antivirus_enabled: false,
            real_time_protection_enabled: false,
            tamper_protected: false,
            engine_version: String::new(),
            signature_version: String::new(),
            signature_age_days: None,
            last_quick_scan: None,
            last_full_scan: None,
            quick_scan_age_days: None,
            full_scan_age_days: None,
            threat_count: 0,
            threats: Vec::new(),
            message: String::new(),
        }
    }
}

/// Deserializer toleran: PowerShell bisa mengirim `null`, satu objek, atau array.
fn de_vec_or_single<'de, D, T>(deserializer: D) -> Result<Vec<T>, D::Error>
where
    D: serde::Deserializer<'de>,
    T: serde::de::DeserializeOwned,
{
    let value = Option::<serde_json::Value>::deserialize(deserializer)?;
    match value {
        None | Some(serde_json::Value::Null) => Ok(Vec::new()),
        Some(serde_json::Value::Array(items)) => items
            .into_iter()
            .map(|item| serde_json::from_value::<T>(item).map_err(serde::de::Error::custom))
            .collect(),
        Some(other) => serde_json::from_value::<T>(other)
            .map(|single| vec![single])
            .map_err(serde::de::Error::custom),
    }
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct RawDefenderStatus {
    #[serde(default)]
    am_service_enabled: bool,
    #[serde(default)]
    antivirus_enabled: bool,
    #[serde(default)]
    real_time_protection_enabled: bool,
    #[serde(default)]
    tamper_protected: bool,
    #[serde(default)]
    engine_version: Option<String>,
    #[serde(default)]
    signature_version: Option<String>,
    #[serde(default)]
    signature_age_days: Option<i64>,
    #[serde(default)]
    last_quick_scan: Option<String>,
    #[serde(default)]
    last_full_scan: Option<String>,
    #[serde(default)]
    quick_scan_age_days: Option<i64>,
    #[serde(default)]
    full_scan_age_days: Option<i64>,
    #[serde(default, deserialize_with = "de_vec_or_single")]
    threats: Vec<DefenderThreat>,
}

fn clean_text(value: Option<String>) -> Option<String> {
    value.and_then(|s| {
        let trimmed = s.trim();
        if trimmed.is_empty() || trimmed.eq_ignore_ascii_case("null") {
            None
        } else {
            Some(trimmed.to_string())
        }
    })
}

fn clean_age_days(value: Option<i64>) -> Option<i64> {
    value.filter(|d| *d >= 0 && *d <= SENTINEL_AGE_DAYS)
}

/// Path absolut lokal yang aman untuk diteruskan ke `MpCmdRun.exe -File`.
pub fn validate_scan_target(raw: &str) -> Result<PathBuf, String> {
    let trimmed = raw.trim();
    if trimmed.is_empty() {
        return Err(tr(
            "Path target tidak boleh kosong.",
            "Target path must not be empty.",
        )
        .into());
    }
    if trimmed.len() > MAX_TARGET_LEN {
        return Err(tr(
            "Path target terlalu panjang (maks 512 karakter).",
            "Target path is too long (max 512 characters).",
        )
        .into());
    }
    if crate::sysbin::is_unsafe_unc_or_control_path(trimmed) {
        return Err(tr(
            "Path UNC / device atau karakter kontrol tidak diizinkan.",
            "UNC / device paths or control characters are not allowed.",
        )
        .into());
    }
    if trimmed
        .chars()
        .any(|c| matches!(c, '*' | '?' | '"' | '<' | '>' | '|'))
    {
        return Err(tr(
            "Path berisi karakter wildcard yang tidak diizinkan.",
            "Path contains disallowed wildcard characters.",
        )
        .into());
    }
    let bytes = trimmed.as_bytes();
    let looks_like_drive_root = bytes.len() == 3
        && bytes[0].is_ascii_alphabetic()
        && bytes[1] == b':'
        && bytes[2] == b'\\';
    if !(looks_like_drive_root
        || (bytes.len() >= 4
            && bytes[0].is_ascii_alphabetic()
            && bytes[1] == b':'
            && bytes[2] == b'\\'))
    {
        return Err(tr(
            "Gunakan path absolut lokal, contoh: C:\\Folder\\Berkas",
            "Use a local absolute path, e.g. C:\\Folder\\File",
        )
        .into());
    }
    let path = Path::new(trimmed);
    if path
        .components()
        .any(|c| matches!(c, Component::ParentDir | Component::CurDir))
    {
        return Err(tr(
            "Path tidak boleh mengandung '.' atau '..'.",
            "Path must not contain '.' or '..' segments.",
        )
        .into());
    }
    let meta = fs::metadata(path).map_err(|_| {
        tr(
            "Folder atau berkas target tidak ditemukan.",
            "Target folder or file was not found.",
        )
        .to_string()
    })?;
    if !meta.is_file() && !meta.is_dir() {
        return Err(tr(
            "Target harus berupa folder atau berkas biasa.",
            "Target must be a regular folder or file.",
        )
        .into());
    }
    Ok(path.to_path_buf())
}

/// Pemetaan tipe scan ke argumen `-ScanType` MpCmdRun (1=Quick, 2=Full, 3=Custom).
pub fn scan_type_flag(scan_type: &str) -> Option<&'static str> {
    match scan_type.trim().to_ascii_lowercase().as_str() {
        "quick" => Some("1"),
        "full" => Some("2"),
        "custom" => Some("3"),
        _ => None,
    }
}

/// Menentukan hasil akhir dari exit code MpCmdRun + output (0 = bersih, 2 = ancaman).
pub fn outcome_for_exit(exit_code: Option<i32>, output: &str) -> &'static str {
    let lower = output.to_ascii_lowercase();
    let no_threats = lower.contains("found no threats")
        || lower.contains("no threats")
        || lower.contains("tidak ada ancaman");
    let threats_found = lower.contains("found threats")
        || lower.contains("threats found")
        || lower.contains("ancaman ditemukan");
    match exit_code {
        Some(2) => "threats_found",
        Some(0) if threats_found && !no_threats => "threats_found",
        Some(0) => "clean",
        _ if no_threats => "clean",
        _ => "failed",
    }
}

/// Mencari `MpCmdRun.exe` di lokasi resmi Windows Defender (tanpa PATH/relatif).
pub fn resolve_mpcmd() -> Option<PathBuf> {
    let pf = std::env::var("ProgramFiles").unwrap_or_else(|_| r"C:\Program Files".into());
    let base = PathBuf::from(&pf).join("Windows Defender");
    let primary = base.join("MpCmdRun.exe");
    if primary.is_file() {
        return Some(primary);
    }
    let platform_dir = base.join("Platform");
    let mut candidates: Vec<PathBuf> = fs::read_dir(&platform_dir)
        .ok()
        .into_iter()
        .flatten()
        .flatten()
        .map(|entry| entry.path().join("MpCmdRun.exe"))
        .filter(|p| p.is_file())
        .collect();
    candidates.sort();
    candidates.pop()
}

struct ScanManager {
    current: DefenderScanState,
    history: Vec<DefenderScanHistoryEntry>,
    history_loaded: bool,
}

impl ScanManager {
    fn new() -> Self {
        Self {
            current: DefenderScanState::default(),
            history: Vec::new(),
            history_loaded: false,
        }
    }

    fn ensure_history_loaded(&mut self) {
        if !self.history_loaded {
            self.history = load_history();
            self.history_loaded = true;
        }
    }
}

static SCAN_MANAGER: OnceLock<Mutex<ScanManager>> = OnceLock::new();

fn manager() -> &'static Mutex<ScanManager> {
    SCAN_MANAGER.get_or_init(|| Mutex::new(ScanManager::new()))
}

fn lock_manager() -> std::sync::MutexGuard<'static, ScanManager> {
    manager().lock().unwrap_or_else(|poisoned| poisoned.into_inner())
}

fn history_path() -> PathBuf {
    paths::subdir("scan").join("history.json")
}

fn load_history() -> Vec<DefenderScanHistoryEntry> {
    let path = history_path();
    let Ok(meta) = fs::metadata(&path) else {
        return Vec::new();
    };
    if meta.len() > MAX_HISTORY_FILE_BYTES {
        return Vec::new();
    }
    let Ok(raw) = fs::read_to_string(&path) else {
        return Vec::new();
    };
    let Ok(mut list) = serde_json::from_str::<Vec<DefenderScanHistoryEntry>>(&raw) else {
        return Vec::new();
    };
    list.truncate(MAX_HISTORY);
    list
}

fn save_history(history: &[DefenderScanHistoryEntry]) {
    let path = history_path();
    if let Some(parent) = path.parent() {
        let _ = fs::create_dir_all(parent);
    }
    if let Ok(json) = serde_json::to_string_pretty(history) {
        let _ = fs::write(&path, json);
    }
}

fn now_local() -> String {
    Local::now().format("%Y-%m-%d %H:%M:%S").to_string()
}

fn next_scan_id() -> String {
    let millis = std::time::SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis())
        .unwrap_or(0);
    let seq = SCAN_ID_COUNTER.fetch_add(1, Ordering::Relaxed);
    format!("scan-{millis}-{seq}")
}

fn push_output_line(state: &mut DefenderScanState, raw: &str) {
    let clean = paths::one_line(raw, 240);
    if clean.is_empty() {
        return;
    }
    if state.output.last().map(|l| l == &clean).unwrap_or(false) {
        return;
    }
    state.output.push(clean);
    if state.output.len() > MAX_OUTPUT_LINES {
        let overflow = state.output.len() - MAX_OUTPUT_LINES;
        state.output.drain(0..overflow);
    }
}

/// State pemindaian saat ini (running/hasil terakhir).
pub fn current_status() -> DefenderScanState {
    lock_manager().current.clone()
}

/// Riwayat pemindaian terbaru lebih dulu.
pub fn history() -> Vec<DefenderScanHistoryEntry> {
    let mut guard = lock_manager();
    guard.ensure_history_loaded();
    guard.history.clone()
}

/// Memulai pemindaian di latar belakang. Mengembalikan state awal `running`.
pub fn start_scan(scan_type: &str, target: Option<&str>) -> Result<DefenderScanState, String> {
    let normalized_type = scan_type.trim().to_ascii_lowercase();
    let Some(flag) = scan_type_flag(&normalized_type) else {
        return Err(tr(
            "Tipe pemindaian tidak dikenal (gunakan quick, full, atau custom).",
            "Unknown scan type (use quick, full, or custom).",
        )
        .into());
    };
    let validated_target = if normalized_type == "custom" {
        Some(validate_scan_target(target.unwrap_or(""))?)
    } else {
        None
    };
    let Some(mpcmd) = resolve_mpcmd() else {
        return Err(tr(
            "Windows Defender (MpCmdRun.exe) tidak ditemukan di sistem ini.",
            "Windows Defender (MpCmdRun.exe) was not found on this system.",
        )
        .into());
    };

    let mut guard = lock_manager();
    if guard.current.running {
        return Err(tr(
            "Pemindaian lain sedang berjalan. Tunggu hingga selesai.",
            "Another scan is already running. Wait for it to finish.",
        )
        .into());
    }
    guard.ensure_history_loaded();

    let mut cmd = Command::new(&mpcmd);
    cmd.args(["-Scan", "-ScanType", flag]);
    if let Some(ref p) = validated_target {
        cmd.arg("-File").arg(p);
    }
    cmd.stdin(Stdio::null())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped());
    #[cfg(windows)]
    cmd.creation_flags(CREATE_NO_WINDOW);

    let child = cmd.spawn().map_err(|e| {
        crate::i18n::err(
            "Gagal memulai Windows Defender Scan",
            "Failed to start Windows Defender Scan",
            e,
        )
    })?;

    let initial_message = match normalized_type.as_str() {
        "quick" => tr(
            "Quick Scan sedang berjalan...",
            "Quick Scan is running...",
        ),
        "full" => tr("Full Scan sedang berjalan...", "Full Scan is running..."),
        _ => tr(
            "Custom Scan sedang berjalan...",
            "Custom Scan is running...",
        ),
    };
    guard.current = DefenderScanState {
        running: true,
        scan_type: normalized_type.clone(),
        target: validated_target
            .as_ref()
            .map(|p| p.to_string_lossy().to_string()),
        started_at: Some(now_local()),
        finished_at: None,
        exit_code: None,
        outcome: "running".into(),
        message: initial_message.into(),
        output: Vec::new(),
    };
    let snapshot = guard.current.clone();
    drop(guard);

    std::thread::spawn(move || monitor_scan(child));
    Ok(snapshot)
}

fn spawn_output_reader<R: Read + Send + 'static>(reader: R) -> std::thread::JoinHandle<()> {
    std::thread::spawn(move || {
        let mut buf = BufReader::new(reader);
        let mut raw: Vec<u8> = Vec::new();
        loop {
            raw.clear();
            match buf.read_until(b'\n', &mut raw) {
                Ok(0) => break,
                Ok(_) => {
                    let text = String::from_utf8_lossy(&raw);
                    let mut guard = lock_manager();
                    for segment in text.split(['\r', '\n']) {
                        push_output_line(&mut guard.current, segment);
                    }
                }
                Err(_) => break,
            }
        }
    })
}

fn monitor_scan(mut child: Child) {
    let stdout_reader = child.stdout.take().map(spawn_output_reader);
    let stderr_reader = child.stderr.take().map(spawn_output_reader);
    let exit_code = child.wait().ok().and_then(|status| status.code());
    if let Some(handle) = stdout_reader {
        let _ = handle.join();
    }
    if let Some(handle) = stderr_reader {
        let _ = handle.join();
    }
    finish_scan(exit_code);
}

fn finish_scan(exit_code: Option<i32>) {
    let (entry, action_log_target) = {
        let mut guard = lock_manager();
        guard.ensure_history_loaded();
        let combined_output = guard.current.output.join("\n");
        let outcome = outcome_for_exit(exit_code, &combined_output).to_string();
        let message = match outcome.as_str() {
            "clean" => tr(
                "Pemindaian selesai: tidak ada ancaman ditemukan.",
                "Scan complete: no threats found.",
            ),
            "threats_found" => tr(
                "Pemindaian selesai: ancaman ditemukan! Buka Windows Security untuk tindakan.",
                "Scan complete: threats found! Open Windows Security to take action.",
            ),
            _ => tr(
                "Pemindaian gagal atau terhenti. Periksa output untuk detail.",
                "Scan failed or was interrupted. Check the output for details.",
            ),
        }
        .to_string();
        let finished_at = now_local();
        guard.current.running = false;
        guard.current.exit_code = exit_code;
        guard.current.outcome = outcome;
        guard.current.message = message;
        guard.current.finished_at = Some(finished_at.clone());
        let target_for_log = guard
            .current
            .target
            .clone()
            .unwrap_or_else(|| "-".to_string());
        let entry = DefenderScanHistoryEntry {
            id: next_scan_id(),
            scan_type: guard.current.scan_type.clone(),
            target: guard.current.target.clone(),
            started_at: guard
                .current
                .started_at
                .clone()
                .unwrap_or_else(|| finished_at.clone()),
            finished_at: Some(finished_at),
            exit_code,
            outcome: guard.current.outcome.clone(),
            message: guard.current.message.clone(),
        };
        let log_target = format!("{} {}", entry.scan_type, target_for_log);
        guard.history.insert(0, entry.clone());
        guard.history.truncate(MAX_HISTORY);
        save_history(&guard.history);
        (entry, log_target)
    };
    crate::audit_log::record(
        "defender.scan.finish",
        &paths::one_line(&action_log_target, 180),
        &format!("exit={:?}", entry.exit_code),
        &entry.outcome,
    );
}

/// Status Windows Defender (Get-MpComputerStatus + Get-MpThreatDetection).
pub fn get_status() -> DefenderStatus {
    let mpcmd_available = resolve_mpcmd().is_some();
    let script = r#"
$s = Get-MpComputerStatus -ErrorAction SilentlyContinue
if ($null -eq $s) { Write-Output "null"; exit }
$d = @(Get-MpThreatDetection -ErrorAction SilentlyContinue | Sort-Object InitialDetectionTime -Descending | Select-Object -First 10 | ForEach-Object {
    [PSCustomObject]@{
        threatId = [string]$_.ThreatID
        threat = [string]$_.Threat
        initialDetectionTime = if ($_.InitialDetectionTime) { $_.InitialDetectionTime.ToString('yyyy-MM-dd HH\:mm\:ss') } else { $null }
        actionSuccess = [bool]$_.ActionSuccess
        resources = @($_.Resources)
    }
})
$out = [PSCustomObject]@{
    amServiceEnabled = [bool]$s.AMServiceEnabled
    antivirusEnabled = [bool]$s.AntivirusEnabled
    realTimeProtectionEnabled = [bool]$s.RealTimeProtectionEnabled
    tamperProtected = [bool]$s.IsTamperProtected
    engineVersion = [string]$s.AMEngineVersion
    signatureVersion = [string]$s.AntivirusSignatureVersion
    signatureAgeDays = if ($null -ne $s.AntivirusSignatureAge) { [int64]$s.AntivirusSignatureAge } else { $null }
    lastQuickScan = if ($s.QuickScanEndTime -and $s.QuickScanEndTime.Year -gt 2000) { $s.QuickScanEndTime.ToString('yyyy-MM-dd HH\:mm\:ss') } else { $null }
    lastFullScan = if ($s.FullScanEndTime -and $s.FullScanEndTime.Year -gt 2000) { $s.FullScanEndTime.ToString('yyyy-MM-dd HH\:mm\:ss') } else { $null }
    quickScanAgeDays = if ($null -ne $s.QuickScanAge) { [int64]$s.QuickScanAge } else { $null }
    fullScanAgeDays = if ($null -ne $s.FullScanAge) { [int64]$s.FullScanAge } else { $null }
    threats = @($d)
}
$out | ConvertTo-Json -Compress -Depth 5
"#;

    match crate::monitor::run_hidden_powershell(script) {
        Ok(out) => {
            let trimmed = out.trim();
            if trimmed.is_empty() || trimmed.eq_ignore_ascii_case("null") {
                return DefenderStatus {
                    available: mpcmd_available,
                    message: tr(
                        "Status Windows Defender tidak tersedia. Pastikan layanan keamanan Windows aktif.",
                        "Windows Defender status is unavailable. Make sure the Windows security service is running.",
                    )
                    .into(),
                    ..Default::default()
                };
            }
            match serde_json::from_str::<RawDefenderStatus>(trimmed) {
                Ok(raw) => {
                    let threat_count = raw.threats.len();
                    DefenderStatus {
                        available: mpcmd_available || raw.am_service_enabled,
                        am_service_enabled: raw.am_service_enabled,
                        antivirus_enabled: raw.antivirus_enabled,
                        real_time_protection_enabled: raw.real_time_protection_enabled,
                        tamper_protected: raw.tamper_protected,
                        engine_version: clean_text(raw.engine_version).unwrap_or_default(),
                        signature_version: clean_text(raw.signature_version).unwrap_or_default(),
                        signature_age_days: clean_age_days(raw.signature_age_days),
                        last_quick_scan: clean_text(raw.last_quick_scan),
                        last_full_scan: clean_text(raw.last_full_scan),
                        quick_scan_age_days: clean_age_days(raw.quick_scan_age_days),
                        full_scan_age_days: clean_age_days(raw.full_scan_age_days),
                        threat_count,
                        threats: raw.threats,
                        message: String::new(),
                    }
                }
                Err(e) => DefenderStatus {
                    available: mpcmd_available,
                    message: crate::i18n::err(
                        "Gagal membaca status Windows Defender",
                        "Failed to read Windows Defender status",
                        e,
                    ),
                    ..Default::default()
                },
            }
        }
        Err(e) => DefenderStatus {
            available: mpcmd_available,
            message: e,
            ..Default::default()
        },
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn scan_type_flag_maps_known_types_only() {
        assert_eq!(scan_type_flag("quick"), Some("1"));
        assert_eq!(scan_type_flag(" FULL "), Some("2"));
        assert_eq!(scan_type_flag("custom"), Some("3"));
        assert_eq!(scan_type_flag("quick;calc"), None);
        assert_eq!(scan_type_flag(""), None);
    }

    #[test]
    fn validates_custom_scan_target_strictly() {
        assert!(validate_scan_target("").is_err());
        assert!(validate_scan_target("relative\\path").is_err());
        assert!(validate_scan_target(r"\\server\share").is_err());
        assert!(validate_scan_target("C:\\Windows\\System32\\*").is_err());
        assert!(validate_scan_target("C:\\Windows\\System32\\..\\x").is_err());
        assert!(validate_scan_target("C:\\folder\nC:\\evil").is_err());
        assert!(validate_scan_target(r"C:\definitely-missing-sandidesk-path-12345").is_err());
        let sys32 = std::env::var("SystemRoot")
            .map(|root| PathBuf::from(root).join("System32"))
            .unwrap_or_else(|_| PathBuf::from(r"C:\Windows\System32"));
        if sys32.is_dir() {
            assert!(validate_scan_target(&sys32.to_string_lossy()).is_ok());
            let valid = sys32.to_string_lossy();
            assert!(validate_scan_target(&format!(" {valid} ")).is_ok());
        }
    }

    #[test]
    fn validates_drive_root_paths() {
        // Drive roots seperti C:\, D:\, E:\ harus lolos validasi path.
        for root in ["C:\\", "D:\\", "E:\\", "F:\\"] {
            if Path::new(root).is_dir() {
                assert!(validate_scan_target(root).is_ok(), "drive root {} should be valid", root);
            }
        }
    }

    #[test]
    fn determines_scan_outcome_from_exit_code_and_output() {
        assert_eq!(outcome_for_exit(Some(0), "Scan finished."), "clean");
        assert_eq!(outcome_for_exit(Some(2), ""), "threats_found");
        assert_eq!(outcome_for_exit(Some(1), "boom"), "failed");
        assert_eq!(outcome_for_exit(None, "Scanning C:\\x found no threats."), "clean");
        assert_eq!(outcome_for_exit(Some(0), "found threats and removed"), "threats_found");
        assert_eq!(outcome_for_exit(Some(1), ""), "failed");
    }

    #[test]
    fn parses_raw_defender_status_with_single_threat_object() {
        let json = r#"{"amServiceEnabled":true,"antivirusEnabled":true,"realTimeProtectionEnabled":true,"tamperProtected":false,"engineVersion":"1.1.1","signatureVersion":"1.2.3","signatureAgeDays":0,"lastQuickScan":"2026-12-28 10:11:00","lastFullScan":null,"quickScanAgeDays":0,"fullScanAgeDays":4294967295,"threats":{"threatId":"2147","threat":"Test","initialDetectionTime":null,"actionSuccess":true,"resources":"file:_C:\\x"}}"#;
        let raw: RawDefenderStatus = serde_json::from_str(json).expect("valid raw status");
        assert!(raw.am_service_enabled);
        assert_eq!(raw.threats.len(), 1);
        assert_eq!(raw.threats[0].resources.len(), 1);
        assert_eq!(clean_age_days(raw.full_scan_age_days), None);
        assert_eq!(clean_age_days(raw.quick_scan_age_days), Some(0));
        let json_null_threats = r#"{"amServiceEnabled":false,"threats":null}"#;
        let raw2: RawDefenderStatus = serde_json::from_str(json_null_threats).expect("valid");
        assert!(raw2.threats.is_empty());
    }

    #[test]
    fn cleans_text_and_placeholder_ages() {
        assert_eq!(clean_text(Some("  ".into())), None);
        assert_eq!(clean_text(Some("null".into())), None);
        assert_eq!(clean_text(Some(" 1.2.3 ".into())), Some("1.2.3".into()));
        assert_eq!(clean_age_days(Some(4294967295)), None);
        assert_eq!(clean_age_days(Some(12)), Some(12));
        assert_eq!(clean_age_days(Some(-1)), None);
    }
}
