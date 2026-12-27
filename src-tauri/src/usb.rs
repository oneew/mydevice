//! R10 - Riwayat Perangkat USB (manual, read-only).
//!
//! Membaca riwayat perangkat USB yang pernah terdaftar di Windows dari registry
//! `HKLM\SYSTEM\CurrentControlSet\Enum\USBSTOR` (storage) dan `...\Enum\USB`
//! (perangkat USB lain). Tidak ada pemantauan latar belakang; hanya berjalan saat
//! user menekan tombol "Pindai Riwayat USB". Hasil disimpan sebagai JSON di
//! `%LOCALAPPDATA%\SandiDesk\reports\SandiDesk-USB-History-*.json`.
//!
//! Catatan: registry tidak menyimpan waktu terakhir perangkat dipakai, jadi laporan
//! ini tidak menampilkan timestamp yang tidak dapat dipastikan.

use crate::paths;
use serde::{Deserialize, Serialize};
use std::fs;

pub const USB_HISTORY_SCHEMA: u32 = 1;
pub const MAX_USB_DEVICES: usize = 500;

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct UsbDevice {
    pub id: String,
    pub name: String,
    pub vendor: String,
    pub product: String,
    pub serial: String,
    /// "Storage" (USBSTOR) atau "USB" (perangkat USB lain).
    pub class: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct UsbHistoryReport {
    pub schema: u32,
    pub scanned_at: String,
    pub devices: Vec<UsbDevice>,
    pub exported_path: String,
    pub warnings: Vec<String>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct UsbHistoryExport<'a> {
    schema: u32,
    scanned_at: &'a str,
    app_version: &'a str,
    devices: &'a [UsbDevice],
}

fn tr<'a>(en: bool, id: &'a str, eng: &'a str) -> &'a str {
    if en { eng } else { id }
}

/// Ekstrak vendor & produk dari nama key registry seperti
/// `Disk&Ven_SanDisk&Prod_Cruzer_Blade&Rev_1.00` atau `VID_0781&PID_5567`.
pub fn parse_vendor_product(key: &str) -> (String, String) {
    let mut vendor = String::new();
    let mut product = String::new();
    for part in key.split('&') {
        let lower = part.to_ascii_lowercase();
        if let Some(rest) = lower.strip_prefix("ven_") {
            vendor = clean_token(&part[part.len() - rest.len()..]);
        } else if let Some(rest) = lower.strip_prefix("vid_") {
            vendor = format!("VID_{}", rest.to_ascii_uppercase());
        } else if let Some(rest) = lower.strip_prefix("prod_") {
            product = clean_token(&part[part.len() - rest.len()..]);
        } else if let Some(rest) = lower.strip_prefix("pid_") {
            product = format!("PID_{}", rest.to_ascii_uppercase());
        }
    }
    (vendor, product)
}

fn clean_token(raw: &str) -> String {
    raw.replace('_', " ").split_whitespace().collect::<Vec<_>>().join(" ")
}

/// Bersihkan `DeviceDesc` registry (mis. `@usbstor.inf,%diskdesc%;Disk drive`).
pub fn clean_device_desc(raw: &str) -> String {
    let after = raw.rsplit(';').next().unwrap_or(raw).trim();
    if after.starts_with('@') {
        String::new()
    } else {
        paths::one_line(after, 120)
    }
}

fn choose_device_name(friendly: &str, desc: &str, vendor: &str, product: &str, fallback: &str) -> String {
    let friendly = clean_device_desc(friendly.trim());
    if !friendly.is_empty() {
        return friendly;
    }
    let desc = clean_device_desc(desc);
    if !desc.is_empty() {
        return desc;
    }
    let vp = format!("{} {}", vendor, product).trim().to_string();
    if !vp.is_empty() {
        return paths::one_line(&vp, 120);
    }
    paths::one_line(fallback, 120)
}

#[cfg(windows)]
fn scan_registry() -> Vec<UsbDevice> {
    use winreg::enums::*;
    use winreg::RegKey;

    let mut out: Vec<UsbDevice> = Vec::new();
    let hklm = RegKey::predef(HKEY_LOCAL_MACHINE);

    // Storage devices (flash drive, external HDD/SSD).
    if let Ok(stor) = hklm.open_subkey("SYSTEM\\CurrentControlSet\\Enum\\USBSTOR") {
        for cat_name in stor.enum_keys().flatten() {
            let Ok(cat) = stor.open_subkey(&cat_name) else {
                continue;
            };
            let (vendor, product) = parse_vendor_product(&cat_name);
            for serial in cat.enum_keys().flatten() {
                if out.len() >= MAX_USB_DEVICES {
                    break;
                }
                let Ok(inst) = cat.open_subkey(&serial) else {
                    continue;
                };
                let desc = inst.get_value::<String, _>("DeviceDesc").unwrap_or_default();
                let friendly = inst.get_value::<String, _>("FriendlyName").unwrap_or_default();
                let name = choose_device_name(&friendly, &desc, &vendor, &product, &cat_name);
                out.push(UsbDevice {
                    id: format!("USBSTOR\\{cat_name}\\{serial}"),
                    name,
                    vendor: vendor.clone(),
                    product: product.clone(),
                    serial,
                    class: "Storage".to_string(),
                });
            }
        }
    }

    // Other USB devices (keyboard, mouse, hub, phone, etc.).
    if let Ok(usb) = hklm.open_subkey("SYSTEM\\CurrentControlSet\\Enum\\USB") {
        for vidpid in usb.enum_keys().flatten() {
            let Ok(vp) = usb.open_subkey(&vidpid) else {
                continue;
            };
            let (mut vendor, product) = parse_vendor_product(&vidpid);
            for serial in vp.enum_keys().flatten() {
                if out.len() >= MAX_USB_DEVICES {
                    break;
                }
                let Ok(inst) = vp.open_subkey(&serial) else {
                    continue;
                };
                let desc = inst.get_value::<String, _>("DeviceDesc").unwrap_or_default();
                let friendly = inst.get_value::<String, _>("FriendlyName").unwrap_or_default();
                if vendor.is_empty() {
                    let mfg = inst.get_value::<String, _>("Mfg").unwrap_or_default();
                    let cleaned = clean_device_desc(&mfg);
                    if !cleaned.is_empty() && !cleaned.contains(' ') && cleaned.chars().all(|c| c.is_ascii_uppercase() || c.is_ascii_digit() || c == '&') {
                        vendor = cleaned;
                    }
                }
                let name = choose_device_name(&friendly, &desc, &vendor, &product, &vidpid);
                out.push(UsbDevice {
                    id: format!("USB\\{vidpid}\\{serial}"),
                    name,
                    vendor: vendor.clone(),
                    product: product.clone(),
                    serial,
                    class: "USB".to_string(),
                });
            }
        }
    }

    out.sort_by(|a, b| {
        a.class
            .cmp(&b.class)
            .then_with(|| a.name.to_lowercase().cmp(&b.name.to_lowercase()))
            .then_with(|| a.serial.cmp(&b.serial))
    });
    out.dedup_by(|a, b| a.id == b.id);
    out.truncate(MAX_USB_DEVICES);
    out
}

#[cfg(not(windows))]
fn scan_registry() -> Vec<UsbDevice> {
    Vec::new()
}

pub fn scan_usb_history() -> Result<UsbHistoryReport, String> {
    let en = crate::i18n::is_en();
    let scanned_at = paths::utc_now_rfc3339();
    let devices = scan_registry();
    let mut warnings: Vec<String> = Vec::new();
    if devices.is_empty() {
        warnings.push(
            tr(
                en,
                "Tidak ada riwayat perangkat USB yang terbaca di registry.",
                "No USB device history could be read from the registry.",
            )
            .to_string(),
        );
    }
    if devices.len() >= MAX_USB_DEVICES {
        warnings.push(if en {
            format!("List capped at {} devices.", MAX_USB_DEVICES)
        } else {
            format!("Daftar dibatasi {} perangkat.", MAX_USB_DEVICES)
        });
    }

    let dir = paths::reports_dir();
    fs::create_dir_all(&dir)
        .map_err(|e| crate::i18n::err("Gagal membuat folder laporan", "Failed to create reports folder", e))?;
    let path = paths::unique_file_path(
        &dir,
        &format!("SandiDesk-USB-History-{}", paths::local_stamp()),
        "json",
    );
    let export = UsbHistoryExport {
        schema: USB_HISTORY_SCHEMA,
        scanned_at: &scanned_at,
        app_version: env!("CARGO_PKG_VERSION"),
        devices: &devices,
    };
    let body = serde_json::to_string_pretty(&export)
        .map_err(|e| crate::i18n::err("Gagal menyusun laporan USB", "Failed to serialize USB report", e))?;
    fs::write(&path, body)
        .map_err(|e| crate::i18n::err("Gagal menulis laporan USB", "Failed to write USB report", e))?;

    Ok(UsbHistoryReport {
        schema: USB_HISTORY_SCHEMA,
        scanned_at,
        devices,
        exported_path: path.to_string_lossy().into_owned(),
        warnings,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_usbstor_key() {
        let (v, p) = parse_vendor_product("Disk&Ven_SanDisk&Prod_Cruzer_Blade&Rev_1.00");
        assert_eq!(v, "SanDisk");
        assert_eq!(p, "Cruzer Blade");
    }

    #[test]
    fn parses_usb_vid_pid() {
        let (v, p) = parse_vendor_product("VID_0781&PID_5567");
        assert_eq!(v, "VID_0781");
        assert_eq!(p, "PID_5567");
    }

    #[test]
    fn cleans_device_desc() {
        assert_eq!(clean_device_desc("@usbstor.inf,%diskdesc%;Disk drive"), "Disk drive");
        assert_eq!(clean_device_desc("USB Mass Storage Device"), "USB Mass Storage Device");
        assert_eq!(clean_device_desc("@battery.inf,%generic%;"), "");
        assert_eq!(
            clean_device_desc("@oem76.inf,%DeviceDesc_RGB_IC%;Integrated Camera"),
            "Integrated Camera"
        );
    }

    #[test]
    fn chooses_clean_device_name() {
        assert_eq!(
            choose_device_name(
                "@oem76.inf,%DeviceDesc_RGB_IC%;Integrated Camera",
                "",
                "VID_13D3",
                "PID_54B6",
                "fallback"
            ),
            "Integrated Camera"
        );
        assert_eq!(
            choose_device_name("", "@usb.inf,%x%;USB Composite Device", "VID_1", "PID_2", "fb"),
            "USB Composite Device"
        );
        assert_eq!(choose_device_name("", "", "SanDisk", "Cruzer Blade", "fb"), "SanDisk Cruzer Blade");
        assert_eq!(choose_device_name("", "", "", "", "fb"), "fb");
    }
}
