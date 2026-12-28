//! F4 - Hardening Checklist.
//!
//! Daftar periksa hardening dengan status otomatis (OK / Rekomendasi / Gagal / Tidak diketahui),
//! skor, referensi kebijakan bebas (milik user), serta perbaikan aman & reversibel untuk beberapa
//! item registry (HKCU/HKLM) yang tersimpan backup-nya di `%LOCALAPPDATA%\SandiDesk\hardening\`.
//! Semua akses jaringan tidak ada; PowerShell batch hanya membaca status lokal.

use crate::monitor;
use crate::paths;
use serde::{Deserialize, Serialize};
use std::collections::BTreeMap;
use std::fs;
use std::path::PathBuf;

pub const HARDENING_SCHEMA: u32 = 1;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct HardeningItem {
    pub id: String,
    pub category: String,
    pub title: String,
    pub description: String,
    pub status: String, // "ok" | "recommend" | "fail" | "unknown"
    pub current: String,
    pub recommendation: String,
    pub fixable: bool,
    pub revertible: bool,
    pub reference: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct HardeningCounts {
    pub ok: u32,
    pub recommend: u32,
    pub fail: u32,
    pub unknown: u32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct HardeningReport {
    pub schema: u32,
    pub generated_at: String,
    pub score: u8,
    pub is_admin: bool,
    pub counts: HardeningCounts,
    pub policy_reference: String,
    pub items: Vec<HardeningItem>,
    pub warnings: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct HardeningFixResult {
    pub item_id: String,
    pub changed: bool,
    pub message: String,
    pub revertible: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
struct RegBackup {
    existed: bool,
    kind: String, // "dword" | "sz"
    dword: Option<u32>,
    text: Option<String>,
}

struct FixSpec {
    id: &'static str,
    hive: &'static str, // "HKLM" | "HKCU"
    path: &'static str,
    value: &'static str,
    kind: &'static str, // "dword" | "sz"
    dword: Option<u32>,
    text: Option<&'static str>,
}

const FIX_SPECS: &[FixSpec] = &[
    FixSpec {
        id: "autorun",
        hive: "HKCU",
        path: "Software\\Microsoft\\Windows\\CurrentVersion\\Policies\\Explorer",
        value: "NoDriveTypeAutoRun",
        kind: "dword",
        dword: Some(0xFF),
        text: None,
    },
    FixSpec {
        id: "smartscreen",
        hive: "HKLM",
        path: "SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Explorer",
        value: "SmartScreenEnabled",
        kind: "sz",
        dword: None,
        text: Some("Warn"),
    },
    FixSpec {
        id: "rdp",
        hive: "HKLM",
        path: "SYSTEM\\CurrentControlSet\\Control\\Terminal Server",
        value: "fDenyTSConnections",
        kind: "dword",
        dword: Some(1),
        text: None,
    },
    FixSpec {
        id: "recall",
        hive: "HKLM",
        path: "SOFTWARE\\Policies\\Microsoft\\Windows\\WindowsAI",
        value: "DisableAIDataAnalysis",
        kind: "dword",
        dword: Some(1),
        text: None,
    },
    FixSpec {
        id: "clipboard_cloud",
        hive: "HKLM",
        path: "SOFTWARE\\Policies\\Microsoft\\Windows\\System",
        value: "AllowCrossDeviceClipboard",
        kind: "dword",
        dword: Some(0),
        text: None,
    },
];

fn fix_spec(id: &str) -> Option<&'static FixSpec> {
    FIX_SPECS.iter().find(|s| s.id == id)
}

fn hardening_dir() -> PathBuf {
    paths::subdir("hardening")
}

fn backups_path() -> PathBuf {
    hardening_dir().join("backups.json")
}

fn reference_path() -> PathBuf {
    hardening_dir().join("reference.txt")
}

fn tr<'a>(en: bool, id: &'a str, eng: &'a str) -> &'a str {
    if en { eng } else { id }
}

fn tr_owned(en: bool, id: &str, eng: &str) -> String {
    if en { eng } else { id }.to_string()
}

// ---------------------------------------------------------------------------
// Referensi kebijakan (teks bebas milik user)
// ---------------------------------------------------------------------------

pub fn load_policy_reference() -> String {
    fs::read_to_string(reference_path())
        .map(|s| paths::one_line(&s, 600))
        .unwrap_or_default()
}

pub fn save_policy_reference(text: &str) -> Result<String, String> {
    let dir = hardening_dir();
    fs::create_dir_all(&dir)
        .map_err(|e| crate::i18n::err("Gagal membuat folder hardening", "Failed to create hardening folder", e))?;
    let cleaned = paths::one_line(text, 600);
    fs::write(reference_path(), cleaned.as_bytes())
        .map_err(|e| crate::i18n::err("Gagal menyimpan referensi kebijakan", "Failed to save policy reference", e))?;
    Ok(cleaned)
}

// ---------------------------------------------------------------------------
// Backup registry untuk perbaikan reversibel
// ---------------------------------------------------------------------------

fn load_backups() -> BTreeMap<String, RegBackup> {
    fs::read_to_string(backups_path())
        .ok()
        .and_then(|s| serde_json::from_str::<BTreeMap<String, RegBackup>>(&s).ok())
        .unwrap_or_default()
}

fn save_backups(map: &BTreeMap<String, RegBackup>) -> Result<(), String> {
    let dir = hardening_dir();
    fs::create_dir_all(&dir)
        .map_err(|e| crate::i18n::err("Gagal membuat folder hardening", "Failed to create hardening folder", e))?;
    let body = serde_json::to_string_pretty(map)
        .map_err(|e| crate::i18n::err("Gagal serialisasi backup", "Failed to serialize backup", e))?;
    fs::write(backups_path(), body)
        .map_err(|e| crate::i18n::err("Gagal menyimpan backup registry", "Failed to save registry backup", e))
}

trait RegWriter: Sized {
    fn set_dword(item_id: &str, path: &str, value: &str, data: u32) -> Result<bool, String>;
    fn set_text(item_id: &str, path: &str, value: &str, data: &str) -> Result<bool, String>;
}

#[cfg(windows)]
mod reg_impl {
    use super::{fix_spec, load_backups, save_backups, RegBackup, RegWriter};
    use winreg::enums::*;
    use winreg::RegKey;

    fn hive_key(hive: &str) -> winreg::HKEY {
        if hive == "HKCU" {
            HKEY_CURRENT_USER
        } else {
            HKEY_LOCAL_MACHINE
        }
    }

    pub fn read_dword(hive: &str, path: &str, value: &str) -> Option<u32> {
        RegKey::predef(hive_key(hive))
            .open_subkey(path)
            .ok()
            .and_then(|k| k.get_value::<u32, _>(value).ok())
    }

    pub fn read_text(hive: &str, path: &str, value: &str) -> Option<String> {
        RegKey::predef(hive_key(hive))
            .open_subkey(path)
            .ok()
            .and_then(|k| k.get_value::<String, _>(value).ok())
    }

    fn record_backup(item_id: &str, backup: RegBackup) -> Result<(), String> {
        let mut map = load_backups();
        if !map.contains_key(item_id) {
            map.insert(item_id.to_string(), backup);
            save_backups(&map)?;
        }
        Ok(())
    }

    pub fn write_dword(item_id: &str, path: &str, value: &str, data: u32) -> Result<bool, String> {
        let Some(spec) = fix_spec(item_id) else {
            return Err("Item tidak dapat diperbaiki otomatis.".to_string());
        };
        if spec.hive == "HKLM" && !crate::monitor::check_is_admin() {
            return Err(crate::i18n::tr(
                "Item ini mengubah pengaturan mesin (HKLM) dan membutuhkan hak Administrator. Jalankan SandiDesk sebagai Administrator.",
                "This item changes a machine setting (HKLM) and requires Administrator rights. Run SandiDesk as Administrator.",
            )
            .to_string());
        }
        let root = RegKey::predef(hive_key(spec.hive));
        let (key, _) = root
            .create_subkey(path)
            .map_err(|e| crate::i18n::err("Gagal membuka kunci registry", "Failed to open registry key", e))?;
        let existing = key.get_value::<u32, _>(value).ok();
        if existing == Some(data) {
            return Ok(false);
        }
        record_backup(
            item_id,
            RegBackup {
                existed: existing.is_some(),
                kind: "dword".to_string(),
                dword: existing,
                text: None,
            },
        )?;
        key.set_value(value, &data)
            .map_err(|e| crate::i18n::err("Gagal menulis nilai registry", "Failed to write registry value", e))?;
        Ok(true)
    }

    pub fn write_text(item_id: &str, path: &str, value: &str, data: &str) -> Result<bool, String> {
        let Some(spec) = fix_spec(item_id) else {
            return Err("Item tidak dapat diperbaiki otomatis.".to_string());
        };
        if spec.hive == "HKLM" && !crate::monitor::check_is_admin() {
            return Err(crate::i18n::tr(
                "Item ini mengubah pengaturan mesin (HKLM) dan membutuhkan hak Administrator. Jalankan SandiDesk sebagai Administrator.",
                "This item changes a machine setting (HKLM) and requires Administrator rights. Run SandiDesk as Administrator.",
            )
            .to_string());
        }
        let root = RegKey::predef(hive_key(spec.hive));
        let (key, _) = root
            .create_subkey(path)
            .map_err(|e| crate::i18n::err("Gagal membuka kunci registry", "Failed to open registry key", e))?;
        let existing = key.get_value::<String, _>(value).ok();
        if existing.as_deref() == Some(data) {
            return Ok(false);
        }
        record_backup(
            item_id,
            RegBackup {
                existed: existing.is_some(),
                kind: "sz".to_string(),
                dword: None,
                text: existing,
            },
        )?;
        key.set_value(value, &data.to_string())
            .map_err(|e| crate::i18n::err("Gagal menulis nilai registry", "Failed to write registry value", e))?;
        Ok(true)
    }

    pub fn revert(spec: &super::FixSpec, backup: &RegBackup) -> Result<(), String> {
        if spec.hive == "HKLM" && !crate::monitor::check_is_admin() {
            return Err(crate::i18n::tr(
                "Membatalkan perubahan ini membutuhkan hak Administrator.",
                "Reverting this change requires Administrator rights.",
            )
            .to_string());
        }
        let root = RegKey::predef(hive_key(spec.hive));
        let key = match root.open_subkey_with_flags(spec.path, KEY_SET_VALUE) {
            Ok(k) => k,
            Err(_) => return Ok(()),
        };
        if !backup.existed {
            let _ = key.delete_value(spec.value);
            return Ok(());
        }
        if backup.kind == "dword" {
            if let Some(v) = backup.dword {
                key.set_value(spec.value, &v)
                    .map_err(|e| crate::i18n::err("Gagal memulihkan nilai registry", "Failed to restore registry value", e))?;
            }
        } else if let Some(t) = backup.text.as_deref() {
            key.set_value(spec.value, &t.to_string())
                .map_err(|e| crate::i18n::err("Gagal memulihkan nilai registry", "Failed to restore registry value", e))?;
        }
        Ok(())
    }

    pub struct WinReader;
    impl RegWriter for WinReader {
        fn set_dword(item_id: &str, path: &str, value: &str, data: u32) -> Result<bool, String> {
            write_dword(item_id, path, value, data)
        }
        fn set_text(item_id: &str, path: &str, value: &str, data: &str) -> Result<bool, String> {
            write_text(item_id, path, value, data)
        }
    }
}

#[cfg(windows)]
use reg_impl::WinReader as Reg;

#[cfg(not(windows))]
struct NonWinReg;
#[cfg(not(windows))]
impl RegWriter for NonWinReg {
    fn set_dword(_: &str, _: &str, _: &str, _: u32) -> Result<bool, String> {
        Err("Windows only".to_string())
    }
    fn set_text(_: &str, _: &str, _: &str, _: &str) -> Result<bool, String> {
        Err("Windows only".to_string())
    }
}
#[cfg(not(windows))]
use NonWinReg as Reg;

#[cfg(windows)]
fn read_hk_dword(hive: &str, path: &str, value: &str) -> Option<u32> {
    reg_impl::read_dword(hive, path, value)
}
#[cfg(not(windows))]
fn read_hk_dword(_hive: &str, _path: &str, _value: &str) -> Option<u32> {
    None
}
#[cfg(windows)]
fn read_hk_text(hive: &str, path: &str, value: &str) -> Option<String> {
    reg_impl::read_text(hive, path, value)
}
#[cfg(not(windows))]
fn read_hk_text(_hive: &str, _path: &str, _value: &str) -> Option<String> {
    None
}

pub fn fix_hardening_item(id: &str) -> Result<HardeningFixResult, String> {
    let Some(spec) = fix_spec(id) else {
        return Err(tr(
            crate::i18n::is_en(),
            "Item ini tidak memiliki perbaikan otomatis (ikuti panduan manual).",
            "This item has no automatic fix (follow the manual guidance).",
        )
        .to_string());
    };
    let changed = if spec.kind == "dword" {
        Reg::set_dword(spec.id, spec.path, spec.value, spec.dword.unwrap_or(0))?
    } else {
        Reg::set_text(spec.id, spec.path, spec.value, spec.text.unwrap_or(""))?
    };
    let message = if changed {
        tr_owned(
            crate::i18n::is_en(),
            "Perbaikan diterapkan. Perubahan sebelumnya dicadangkan dan dapat dibatalkan.",
            "Fix applied. The previous value was backed up and can be reverted.",
        )
    } else {
        tr_owned(
            crate::i18n::is_en(),
            "Pengaturan sudah sesuai; tidak ada perubahan.",
            "Setting is already compliant; nothing changed.",
        )
    };
    Ok(HardeningFixResult {
        item_id: id.to_string(),
        changed,
        message,
        revertible: load_backups().contains_key(id),
    })
}

pub fn revert_hardening_item(id: &str) -> Result<HardeningFixResult, String> {
    let Some(spec) = fix_spec(id) else {
        return Err(tr(
            crate::i18n::is_en(),
            "Item ini tidak memiliki perbaikan otomatis untuk dibatalkan.",
            "This item has no automatic fix to revert.",
        )
        .to_string());
    };
    let mut backups = load_backups();
    let Some(backup) = backups.remove(id) else {
        return Err(tr(
            crate::i18n::is_en(),
            "Tidak ada cadangan perubahan untuk item ini.",
            "No change backup exists for this item.",
        )
        .to_string());
    };
    #[cfg(windows)]
    reg_impl::revert(spec, &backup)?;
    save_backups(&backups)?;
    Ok(HardeningFixResult {
        item_id: id.to_string(),
        changed: true,
        message: tr_owned(
            crate::i18n::is_en(),
            "Perubahan dibatalkan ke nilai sebelumnya.",
            "Change reverted to the previous value.",
        ),
        revertible: false,
    })
}

// ---------------------------------------------------------------------------
// Deteksi status
// ---------------------------------------------------------------------------

#[derive(Debug, Default, Clone)]
struct BatchStatus {
    defender: Option<(bool, bool, i64)>,
    bitlocker: Option<String>,
    secure_boot: Option<bool>,
    tpm: Option<(bool, bool)>,
    hotfix_date: Option<String>,
    admin_count: Option<u32>,
}

fn parse_batch_status(lines: &str) -> BatchStatus {
    let mut s = BatchStatus::default();
    for raw in lines.lines() {
        let line = raw.trim();
        let parts: Vec<&str> = line.split('|').collect();
        match parts.first().copied() {
            Some("DEF") if parts.len() >= 4 => {
                if let (Ok(a), Ok(b), Ok(age)) = (
                    parts[1].trim().parse::<i32>(),
                    parts[2].trim().parse::<i32>(),
                    parts[3].trim().parse::<i64>(),
                ) {
                    s.defender = Some((a != 0, b != 0, age));
                }
            }
            Some("BL") if parts.len() >= 2 => {
                let st = parts[1].trim();
                if !st.eq_ignore_ascii_case("ERR") && !st.is_empty() {
                    s.bitlocker = Some(st.to_string());
                }
            }
            Some("SB") if parts.len() >= 2 => {
                let v = parts[1].trim().to_ascii_lowercase();
                if v == "true" {
                    s.secure_boot = Some(true);
                } else if v == "false" {
                    s.secure_boot = Some(false);
                }
            }
            Some("TPM") if parts.len() >= 3 => {
                if let (Ok(p), Ok(r)) = (parts[1].trim().parse::<i32>(), parts[2].trim().parse::<i32>()) {
                    s.tpm = Some((p != 0, r != 0));
                }
            }
            Some("HF") if parts.len() >= 2 => {
                let d = parts[1].trim();
                if d.len() == 10 && d.chars().all(|c| c.is_ascii_digit() || c == '-') {
                    s.hotfix_date = Some(d.to_string());
                }
            }
            Some("ADM") if parts.len() >= 2 => {
                if let Ok(n) = parts[1].trim().parse::<u32>() {
                    s.admin_count = Some(n);
                }
            }
            _ => {}
        }
    }
    s
}

fn query_batch_status() -> (BatchStatus, Vec<String>) {
    let script = r#"
try { $mp = Get-MpComputerStatus -ErrorAction Stop; Write-Output ("DEF|" + [int][bool]$mp.AntivirusEnabled + "|" + [int][bool]$mp.RealTimeProtectionEnabled + "|" + [int]$mp.AntivirusSignatureAge) } catch { Write-Output "DEF|ERR" }
try { $root = [System.IO.Path]::GetPathRoot($env:SystemDrive); $v = Get-BitLockerVolume -MountPoint $root -ErrorAction Stop; Write-Output ("BL|" + [string]$v.ProtectionStatus) } catch { Write-Output "BL|ERR" }
try { $sb = Confirm-SecureBootUEFI -ErrorAction Stop; Write-Output ("SB|" + [bool]$sb) } catch { Write-Output "SB|ERR" }
try { $tpm = Get-Tpm -ErrorAction Stop; Write-Output ("TPM|" + [int][bool]$tpm.TpmPresent + "|" + [int][bool]$tpm.TpmReady) } catch { Write-Output "TPM|ERR" }
try { $hf = Get-HotFix -ErrorAction Stop | Where-Object { $_.InstalledOn } | Sort-Object InstalledOn -Descending | Select-Object -First 1; if ($hf) { Write-Output ("HF|" + $hf.InstalledOn.ToString('yyyy-MM-dd')) } else { Write-Output "HF|ERR" } } catch { Write-Output "HF|ERR" }
try { $g = Get-LocalGroup -SID 'S-1-5-32-544' -ErrorAction Stop; $m = @(Get-LocalGroupMember -Group $g.Name -ErrorAction Stop | Where-Object { $_.ObjectClass -eq 'User' }); Write-Output ("ADM|" + $m.Count) } catch { Write-Output "ADM|ERR" }
"#;
    match monitor::run_hidden_powershell(script) {
        Ok(out) => (parse_batch_status(&out), Vec::new()),
        Err(e) => (
            BatchStatus::default(),
            vec![format!("hardeningProbe: {}", paths::one_line(&e, 160))],
        ),
    }
}

fn firewall_registry_status() -> Option<(bool, String)> {
    let paths = [
        ("Domain", "SYSTEM\\CurrentControlSet\\Services\\SharedAccess\\Parameters\\FirewallPolicy\\DomainProfile"),
        ("Private", "SYSTEM\\CurrentControlSet\\Services\\SharedAccess\\Parameters\\FirewallPolicy\\StandardProfile"),
        ("Public", "SYSTEM\\CurrentControlSet\\Services\\SharedAccess\\Parameters\\FirewallPolicy\\PublicProfile"),
    ];
    let mut disabled: Vec<&str> = Vec::new();
    let mut missing = 0usize;
    for (label, path) in paths {
        match read_hk_dword("HKLM", path, "EnableFirewall") {
            Some(0) => disabled.push(label),
            Some(_) => {}
            None => missing += 1,
        }
    }
    if missing == paths.len() {
        return None;
    }
    if !disabled.is_empty() {
        return Some((false, format!("Nonaktif: {}", disabled.join(", "))));
    }
    if missing > 0 {
        return None;
    }
    Some((true, "Domain, Private, Public aktif".to_string()))
}

fn smbv1_status() -> (String, String, String) {
    let smb1 = read_hk_dword("HKLM", "SYSTEM\\CurrentControlSet\\Services\\LanmanServer\\Parameters", "SMB1");
    let mrx_start = read_hk_dword("HKLM", "SYSTEM\\CurrentControlSet\\Services\\mrxsmb10", "Start");
    let mrx_key = read_hk_dword("HKLM", "SYSTEM\\CurrentControlSet\\Services\\LanmanServer\\Parameters", "SMB1");
    if smb1 == Some(0) || mrx_start == Some(4) {
        return (
            "ok".into(),
            "SMBv1 nonaktif (registry)".into(),
            "Tidak ada perubahan diperlukan.".into(),
        );
    }
    if smb1.is_none() && mrx_start.is_none() && mrx_key.is_none() {
        // Service mrxsmb10 tidak ada pada Windows modern = SMBv1 tidak terpasang.
        return (
            "ok".into(),
            "Komponen SMBv1 tidak terpasang".into(),
            "Tidak ada perubahan diperlukan.".into(),
        );
    }
    (
        "recommend".into(),
        format!(
            "SMB1={:?}, mrxsmb10 Start={:?}",
            smb1.map(|v| v.to_string()).unwrap_or_else(|| "tidak ada".into()),
            mrx_start.map(|v| v.to_string()).unwrap_or_else(|| "tidak ada".into())
        ),
        "Nonaktifkan SMBv1 lewat Windows Features / Set-SmbServerConfiguration -EnableSMB1Protocol $false (butuh Administrator; tidak dilakukan otomatis).".into(),
    )
}

fn days_since(date: &str, today_utc: chrono::NaiveDate) -> Option<i64> {
    chrono::NaiveDate::parse_from_str(date, "%Y-%m-%d")
        .ok()
        .map(|d| (today_utc - d).num_days())
}

pub fn compute_score(counts: &HardeningCounts) -> u8 {
    let total = counts.ok + counts.recommend + counts.fail + counts.unknown;
    if total == 0 {
        return 0;
    }
    // unknown dihitung setengah agar skor tidak menyesatkan saat data tidak terbaca.
    let weighted = counts.ok as f64 + counts.recommend as f64 * 0.5 + counts.unknown as f64 * 0.5;
    ((weighted / total as f64) * 100.0).round().clamp(0.0, 100.0) as u8
}

pub fn run_hardening_checklist() -> HardeningReport {
    let en = crate::i18n::is_en();
    let is_admin = monitor::check_is_admin();
    let (batch, warnings) = query_batch_status();
    let backups = load_backups();
    let mut items: Vec<HardeningItem> = Vec::new();

    let push = |items: &mut Vec<HardeningItem>,
                id: &str,
                category: &str,
                title_id: &str,
                title_en: &str,
                desc_id: &str,
                desc_en: &str,
                status: &str,
                current: String,
                rec_id: &str,
                rec_en: &str,
                fixable: bool,
                reference: &str| {
        items.push(HardeningItem {
            id: id.to_string(),
            category: category.to_string(),
            title: tr_owned(en, title_id, title_en),
            description: tr_owned(en, desc_id, desc_en),
            status: status.to_string(),
            current,
            recommendation: tr_owned(en, rec_id, rec_en),
            fixable,
            revertible: backups.contains_key(id),
            reference: reference.to_string(),
        });
    };

    // 1. UAC
    {
        let enable_lua = read_hk_dword("HKLM", "SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Policies\\System", "EnableLUA");
        let consent = read_hk_dword("HKLM", "SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Policies\\System", "ConsentPromptBehaviorAdmin");
        let (st, cur, rec_id, rec_en) = match (enable_lua, consent) {
            (Some(0), _) => ("fail", "EnableLUA = 0 (UAC nonaktif)".to_string(), "Aktifkan UAC di Control Panel > User Accounts > Change User Account Control settings.", "Enable UAC in Control Panel > User Accounts > Change User Account Control settings."),
            (Some(1), Some(0)) => ("recommend", "EnableLUA = 1, ConsentPromptBehaviorAdmin = 0 (Never notify)".to_string(), "Naikkan level UAC minimal ke 'Notify me only when apps try to make changes' (ConsentPromptBehaviorAdmin >= 2).", "Raise the UAC slider to at least 'Notify me only when apps try to make changes' (ConsentPromptBehaviorAdmin >= 2)."),
            (Some(1), _) => ("ok", "UAC aktif (EnableLUA = 1)".to_string(), "Tidak ada perubahan diperlukan.", "No action required."),
            (Some(_), _) => ("ok", "UAC aktif (EnableLUA != 0)".to_string(), "Tidak ada perubahan diperlukan.", "No action required."),
            (None, _) => ("unknown", "Nilai EnableLUA tidak terbaca".to_string(), "Periksa kebijakan UAC secara manual.", "Check UAC policy manually."),
        };
        push(&mut items, "uac", "account", "User Account Control (UAC)", "User Account Control (UAC)", "Mencegah elevasi hak Administrator tanpa konfirmasi user.", "Prevents silent elevation to Administrator rights.", st, cur, rec_id, rec_en, false, "Microsoft Security Baseline");
    }

    // 2. Defender + update definisi
    {
        let (st, cur, rec_id, rec_en) = match batch.defender {
            Some((av, rtp, age)) if av && rtp && age <= 3 => ("ok", format!("Antivirus aktif, real-time aktif, definisi {} hari", age), "Tidak ada perubahan diperlukan.", "No action required."),
            Some((av, rtp, age)) if av && rtp => ("recommend", format!("Proteksi aktif, tetapi definisi berumur {} hari", age), "Jalankan Windows Update / Update definisi keamanan di Windows Security.", "Run Windows Update / security definition update in Windows Security."),
            Some((av, rtp, age)) => ("fail", format!("Antivirus={}, Real-time={}, definisi {} hari", av, rtp, age), "Aktifkan Microsoft Defender Antivirus dan Real-time Protection (atau pastikan antivirus pihak ketiga aktif).", "Enable Microsoft Defender Antivirus and Real-time Protection (or ensure a third-party AV is active)."),
            None => ("unknown", "Status Defender tidak terbaca (butuh hak Admin / Defender)".to_string(), "Periksa Windows Security secara manual.", "Check Windows Security manually."),
        };
        push(&mut items, "defender", "system", "Windows Defender Antivirus", "Windows Defender Antivirus", "Antivirus aktif, proteksi real-time, dan definisi tidak kedaluwarsa.", "Antivirus enabled, real-time protection on, and definitions not stale.", st, cur, rec_id, rec_en, false, "Microsoft Defender");
    }

    // 3. Firewall semua profil
    {
        let (st, cur, rec_id, rec_en) = match firewall_registry_status() {
            Some((true, cur)) => ("ok".to_string(), cur, "Tidak ada perubahan diperlukan.", "No action required."),
            Some((false, cur)) => ("fail".to_string(), cur, "Aktifkan Windows Defender Firewall untuk semua profil di Windows Security.", "Enable Windows Defender Firewall for all profiles in Windows Security."),
            None => ("unknown".to_string(), "Status firewall registry tidak lengkap".to_string(), "Periksa Windows Security > Firewall & network protection.", "Check Windows Security > Firewall & network protection."),
        };
        push(&mut items, "firewall", "network", "Firewall semua profil", "Firewall - all profiles", "Domain, Private, dan Public profile harus aktif.", "Domain, Private, and Public profiles must be enabled.", &st, cur, rec_id, rec_en, false, "Microsoft Security Baseline");
    }

    // 4. BitLocker / Device Encryption
    {
        let (st, cur, rec_id, rec_en) = match batch.bitlocker.as_deref() {
            Some(v) if v.eq_ignore_ascii_case("On") => ("ok", "Proteksi BitLocker aktif pada drive sistem".to_string(), "Tidak ada perubahan diperlukan.", "No action required."),
            Some(v) => ("recommend", format!("Proteksi BitLocker: {}", v), "Aktifkan BitLocker / Device Encryption untuk drive sistem dan simpan recovery key di tempat aman.", "Enable BitLocker / Device Encryption for the system drive and store the recovery key safely."),
            None => ("unknown", "Status BitLocker tidak terbaca".to_string(), "Periksa Manage BitLocker / Settings > Privacy & security > Device encryption.", "Check Manage BitLocker / Settings > Privacy & security > Device encryption."),
        };
        push(&mut items, "bitlocker", "system", "BitLocker / Device Encryption", "BitLocker / Device Encryption", "Melindungi data saat perangkat hilang atau dicuri.", "Protects data if the device is lost or stolen.", st, cur, rec_id, rec_en, false, "Microsoft Security Baseline");
    }

    // 5. Secure Boot
    {
        let (st, cur, rec_id, rec_en) = match batch.secure_boot {
            Some(true) => ("ok", "Secure Boot aktif".to_string(), "Tidak ada perubahan diperlukan.", "No action required."),
            Some(false) => ("fail", "Secure Boot nonaktif".to_string(), "Aktifkan Secure Boot di firmware UEFI (butuh perubahan BIOS; tidak dilakukan otomatis).", "Enable Secure Boot in UEFI firmware (requires BIOS change; not done automatically)."),
            None => ("unknown", "Status Secure Boot tidak terbaca (kemungkinan legacy BIOS / VM)".to_string(), "Pastikan perangkat memakai UEFI + Secure Boot bila didukung.", "Ensure the device uses UEFI + Secure Boot when supported."),
        };
        push(&mut items, "secure_boot", "system", "Secure Boot", "Secure Boot", "Mencegah bootloader/OS tidak bertanda tangan dimuat saat boot.", "Prevents unsigned bootloaders/OS from loading during boot.", st, cur, rec_id, rec_en, false, "Microsoft Security Baseline");
    }

    // 6. TPM
    {
        let (st, cur, rec_id, rec_en) = match batch.tpm {
            Some((true, true)) => ("ok", "TPM hadir dan siap (ready)".to_string(), "Tidak ada perubahan diperlukan.", "No action required."),
            Some((true, false)) => ("recommend", "TPM hadir tetapi belum siap".to_string(), "Inisialisasi/clear TPM lewat Windows Security atau tpm.msc bila diperlukan.", "Initialize/clear TPM via Windows Security or tpm.msc if needed."),
            Some((false, _)) => ("fail", "TPM tidak terdeteksi".to_string(), "Aktifkan TPM/PTT/fTPM di firmware UEFI bila perangkat mendukung.", "Enable TPM/PTT/fTPM in UEFI firmware if supported."),
            None => ("unknown", "Status TPM tidak terbaca".to_string(), "Periksa tpm.msc secara manual.", "Check tpm.msc manually."),
        };
        push(&mut items, "tpm", "system", "TPM (Trusted Platform Module)", "TPM (Trusted Platform Module)", "Dibutuhkan BitLocker, Windows Hello, dan integritas boot.", "Required by BitLocker, Windows Hello, and boot integrity.", st, cur, rec_id, rec_en, false, "Microsoft Security Baseline");
    }

    // 7. SMBv1
    {
        let (st, cur, rec) = smbv1_status();
        push(&mut items, "smbv1", "network", "SMBv1 nonaktif", "SMBv1 disabled", "Protokol file-sharing lama tanpa mitigasi modern; target utama worm ransomware.", "Legacy file-sharing protocol without modern mitigations; a prime ransomware/worm target.", &st, cur, &rec, &rec, false, "Microsoft KB2696547");
    }

    // 8. RDP
    {
        let deny = read_hk_dword("HKLM", "SYSTEM\\CurrentControlSet\\Control\\Terminal Server", "fDenyTSConnections");
        let nla = read_hk_dword("HKLM", "SYSTEM\\CurrentControlSet\\Control\\Terminal Server\\WinStations\\RDP-Tcp", "UserAuthentication");
        let (st, cur, rec_id, rec_en) = match deny {
            Some(1) => ("ok", "Remote Desktop nonaktif (fDenyTSConnections = 1)".to_string(), "Tidak ada perubahan diperlukan.", "No action required."),
            Some(0) if nla == Some(1) => ("recommend", "RDP aktif, NLA diwajibkan".to_string(), "Bila RDP tidak dipakai, nonaktifkan Remote Desktop.", "If RDP is not used, disable Remote Desktop."),
            Some(0) => ("fail", "RDP aktif tanpa Network Level Authentication".to_string(), "Nonaktifkan Remote Desktop atau wajibkan NLA.", "Disable Remote Desktop or enforce NLA."),
            _ => ("unknown", "Status RDP tidak terbaca".to_string(), "Periksa Settings > System > Remote Desktop.", "Check Settings > System > Remote Desktop."),
        };
        let fixable = deny != Some(1) && deny.is_some();
        push(&mut items, "rdp", "network", "Remote Desktop (RDP)", "Remote Desktop (RDP)", "Mengurangi permukaan serangan jarak jauh.", "Reduces remote attack surface.", st, cur, rec_id, rec_en, fixable, "Microsoft Security Baseline");
    }

    // 9. Autorun/Autoplay
    {
        let v = read_hk_dword("HKCU", "Software\\Microsoft\\Windows\\CurrentVersion\\Policies\\Explorer", "NoDriveTypeAutoRun");
        let (st, cur) = match v {
            Some(x) if x & 0xFF == 0xFF => ("ok", "NoDriveTypeAutoRun = 0xFF (semua drive)".to_string()),
            Some(x) => ("recommend", format!("NoDriveTypeAutoRun = 0x{:X} (belum semua drive)", x)),
            None => ("recommend", "Kebijakan AutoRun belum diatur".to_string()),
        };
        push(&mut items, "autorun", "system", "AutoRun / AutoPlay nonaktif", "AutoRun / AutoPlay disabled", "Mencegah eksekusi otomatis dari USB/drive yang dapat dipindai.", "Prevents automatic execution from removable/network drives.", st, cur, "Terapkan NoDriveTypeAutoRun = 0xFF untuk semua drive.", "Apply NoDriveTypeAutoRun = 0xFF for all drives.", true, "Microsoft Security Baseline");
    }

    // 10. SmartScreen
    {
        let v = read_hk_text("HKLM", "SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Explorer", "SmartScreenEnabled");
        let (st, cur) = match v.as_deref().map(|s| s.trim().to_ascii_lowercase()) {
            Some(ref s) if matches!(s.as_str(), "warn" | "requireadmin" | "block") => ("ok", format!("SmartScreenEnabled = {}", v.clone().unwrap_or_default())),
            Some(ref s) if s == "off" => ("recommend", "SmartScreenEnabled = Off".to_string()),
            Some(s) => ("recommend", format!("SmartScreenEnabled = {}", s)),
            None => ("recommend", "SmartScreen belum terkonfigurasi".to_string()),
        };
        push(&mut items, "smartscreen", "system", "Microsoft Defender SmartScreen", "Microsoft Defender SmartScreen", "Memblokir aplikasi/unduhan yang tidak dikenal atau bereputasi buruk.", "Blocks unknown or low-reputation apps and downloads.", st, cur, "Setel SmartScreen ke 'Warn' atau lebih ketat.", "Set SmartScreen to 'Warn' or stricter.", true, "Microsoft Security Baseline");
    }

    // 11. Windows Update terbaru
    {
        let today = chrono::Utc::now().date_naive();
        let (st, cur, rec_id, rec_en) = match batch.hotfix_date.as_deref().and_then(|d| days_since(d, today).map(|age| (d, age))) {
            Some((d, age)) if age <= 45 => ("ok", format!("Hotfix terakhir terpasang {} ({} hari lalu)", d, age), "Tidak ada perubahan diperlukan.", "No action required."),
            Some((d, age)) => ("recommend", format!("Hotfix terakhir terpasang {} ({} hari lalu)", d, age), "Periksa Windows Update dan pasang pembaruan keamanan terbaru.", "Check Windows Update and install the latest security updates."),
            None => ("unknown", "Tanggal pembaruan terakhir tidak terbaca".to_string(), "Periksa Windows Update secara manual.", "Check Windows Update manually."),
        };
        push(&mut items, "windows_update", "update", "Windows Update terbaru", "Recent Windows Update", "Host yang tidak dipatch adalah pintu masuk umum bagi aktor ancaman.", "Unpatched hosts are a common entry point for threat actors.", st, cur, rec_id, rec_en, false, "Microsoft Security Update Guide");
    }

    // 12. Jumlah akun administrator
    {
        let (st, cur, rec_id, rec_en) = match batch.admin_count {
            Some(n) if n <= 2 => ("ok", format!("{} akun user di grup Administrators", n), "Tidak ada perubahan diperlukan.", "No action required."),
            Some(n) => ("recommend", format!("{} akun user di grup Administrators", n), "Kurangi anggota grup Administrators ke minimum yang diperlukan.", "Reduce Administrators group membership to the required minimum."),
            None => ("unknown", "Keanggotaan grup Administrators tidak terbaca".to_string(), "Periksa Local Users and Groups (lusrmgr.msc).", "Check Local Users and Groups (lusrmgr.msc)."),
        };
        push(&mut items, "admin_accounts", "account", "Akun administrator minimum", "Minimal administrator accounts", "Mengurangi dampak bila satu akun admin dipakai bersama.", "Limits impact if one admin account is shared or compromised.", st, cur, rec_id, rec_en, false, "Microsoft Security Baseline");
    }

    // 13. Windows Recall / AI data analysis
    {
        let v = read_hk_dword("HKLM", "SOFTWARE\\Policies\\Microsoft\\Windows\\WindowsAI", "DisableAIDataAnalysis");
        let (st, cur) = match v {
            Some(1) => ("ok", "Dinonaktifkan via kebijakan (DisableAIDataAnalysis = 1)".to_string()),
            _ => ("recommend", "Kebijakan Recall belum diatur".to_string()),
        };
        push(&mut items, "recall", "privacy", "Windows Recall / AI data analysis", "Windows Recall / AI data analysis", "Bila perangkat mendukung Recall, nonaktifkan analisis data AI agar tangkapan layar tidak tersimpan.", "If the device supports Recall, disable AI data analysis so snapshots are not stored.", st, cur, "Terapkan kebijakan DisableAIDataAnalysis = 1 (relevan pada Windows 11 yang mendukung Recall).", "Apply policy DisableAIDataAnalysis = 1 (relevant on Windows 11 with Recall support).", true, "Microsoft Recall policy");
    }

    // 14. Sinkronisasi clipboard lintas perangkat
    {
        let v = read_hk_dword("HKLM", "SOFTWARE\\Policies\\Microsoft\\Windows\\System", "AllowCrossDeviceClipboard");
        let (st, cur) = match v {
            Some(0) => ("ok", "Dinonaktifkan via kebijakan (AllowCrossDeviceClipboard = 0)".to_string()),
            _ => ("recommend", "Kebijakan clipboard cloud belum diatur".to_string()),
        };
        push(&mut items, "clipboard_cloud", "privacy", "Sinkronisasi clipboard cloud", "Cloud clipboard sync", "Mencegah isi clipboard (termasuk data sensitif) disinkronkan antar perangkat.", "Prevents clipboard contents (including sensitive data) from syncing across devices.", st, cur, "Terapkan kebijakan AllowCrossDeviceClipboard = 0.", "Apply policy AllowCrossDeviceClipboard = 0.", true, "Microsoft Security Baseline");
    }

    let mut counts = HardeningCounts::default();
    for it in &items {
        match it.status.as_str() {
            "ok" => counts.ok += 1,
            "fail" => counts.fail += 1,
            "unknown" => counts.unknown += 1,
            _ => counts.recommend += 1,
        }
    }
    let score = compute_score(&counts);

    HardeningReport {
        schema: HARDENING_SCHEMA,
        generated_at: paths::utc_now_rfc3339(),
        score,
        is_admin,
        counts,
        policy_reference: load_policy_reference(),
        items,
        warnings,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_batch_output() {
        let out = "DEF|1|1|2\nBL|On\nSB|True\nTPM|1|1\nHF|2026-12-01\nADM|2\n";
        let s = parse_batch_status(out);
        assert_eq!(s.defender, Some((true, true, 2)));
        assert_eq!(s.bitlocker.as_deref(), Some("On"));
        assert_eq!(s.secure_boot, Some(true));
        assert_eq!(s.tpm, Some((true, true)));
        assert_eq!(s.hotfix_date.as_deref(), Some("2026-12-01"));
        assert_eq!(s.admin_count, Some(2));
    }

    #[test]
    fn ignores_error_lines_in_batch() {
        let s = parse_batch_status("DEF|ERR\nBL|ERR\nSB|ERR\nTPM|ERR\nHF|ERR\nADM|ERR\n");
        assert!(s.defender.is_none());
        assert!(s.bitlocker.is_none());
        assert!(s.secure_boot.is_none());
        assert!(s.tpm.is_none());
        assert!(s.hotfix_date.is_none());
        assert!(s.admin_count.is_none());
    }

    #[test]
    fn scores_ok_recommend_fail_unknown() {
        let counts = HardeningCounts { ok: 10, recommend: 2, fail: 2, unknown: 0 };
        assert_eq!(compute_score(&counts), 79);
        let counts = HardeningCounts { ok: 0, recommend: 0, fail: 0, unknown: 0 };
        assert_eq!(compute_score(&counts), 0);
        let counts = HardeningCounts { ok: 4, recommend: 0, fail: 0, unknown: 4 };
        assert_eq!(compute_score(&counts), 75);
    }

    #[test]
    fn fix_specs_are_well_formed() {
        for spec in FIX_SPECS {
            assert!(spec.hive == "HKLM" || spec.hive == "HKCU");
            assert!(!spec.path.contains("../"));
            assert!(spec.kind == "dword" || spec.kind == "sz");
            if spec.kind == "dword" {
                assert!(spec.dword.is_some());
            } else {
                assert!(spec.text.is_some());
            }
        }
        assert!(fix_specs().len() >= 5);
        assert!(fix_spec("nope").is_none());
    }

    fn fix_specs() -> Vec<&'static FixSpec> {
        FIX_SPECS.iter().collect()
    }
}
