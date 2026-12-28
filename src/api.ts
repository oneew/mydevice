import { invoke } from "@tauri-apps/api/core";
import { open } from "@tauri-apps/plugin-dialog";
import { openUrl } from "@tauri-apps/plugin-opener";
import type {
  ActionResponse,
  ActiveShieldConfig,
  ActiveShieldScanResult,
  AlertHistoryEntry,
  AlertRule,
  AlertRulesConfig,
  AppBandwidthEntry,
  AppLanguage,
  AuditLogReport,
  BackupExportResult,
  BackupRestoreResult,
  BaselineDiffReport,
  BaselineSummary,
  BatteryHealthReport,
  CleanResult,
  CleanerCategory,
  DefenderScanHistoryEntry,
  DefenderScanState,
  DefenderScanType,
  DefenderStatus,
  DevJunkScanResult,
  DeviceDriverHealthReport,
  DiagnosticReport,
  DiskHealthInfo,
  DnsStatusReport,
  DuplicateScanResult,
  EvidenceOptions,
  EvidencePackResult,
  EvidencePackSummary,
  IncidentReportResult,
  FileLockReport,
  FileSecurityReport,
  FirewallRuleItem,
  FolderDiffReport,
  FolderSnapshot,
  FolderSnapshotSummary,
  GithubCommunityStats,
  HardeningFixResult,
  HardeningReport,
  HardwareSpec,
  HistoryPoint,
  HostsReport,
  InstalledApp,
  IocImportResult,
  IocScanReport,
  IocWatchlist,
  LanDevice,
  NetworkConnection,
  NetworkDiagnostics,
  OemThermalState,
  PowerPlanInfo,
  PrivacyAccessEntry,
  PrivacyTweakItem,
  ProcessEntry,
  RamHealthReport,
  RamTrimResult,
  ReportTemplate,
  ScheduledTaskItem,
  SecurityAuditReport,
  StabilityHealthReport,
  StartupItem,
  StorageAnalysis,
  SuspiciousProcess,
  SystemEventItem,
  SystemSnapshot,
  ThermalGpuHealthReport,
  TrayIconMode,
  UpdateCheckResult,
  UsbHistoryReport,
  WakeLockReport,
  WidgetRuntimeConfig,
  WingetUpgradeList,
} from "./types";

export const api = {
  getSystemSnapshot: () => invoke<SystemSnapshot>("get_system_snapshot"),
  setTrayTempMode: (enabled: boolean) => invoke<boolean>("set_tray_temp_mode", { enabled }),
  setTrayIconMode: (mode: TrayIconMode) => invoke<TrayIconMode>("set_tray_icon_mode", { mode }),
  getTrayTempMode: () => invoke<boolean>("get_tray_temp_mode"),
  setCloseToTray: (enabled: boolean) => invoke<boolean>("set_close_to_tray", { enabled }),
  configureWidget: (config: WidgetRuntimeConfig) => invoke<boolean>("configure_widget", { config }),
  getWidgetConfig: () => invoke<WidgetRuntimeConfig>("get_widget_config"),
  getProcesses: () => invoke<ProcessEntry[]>("get_processes"),
  killProcess: (pid: number, killTree = false) =>
    invoke<string>("kill_process", { pid, killTree }),
  killAppByName: (name: string) => invoke<string>("kill_app_by_name", { name }),
  trimRam: () => invoke<RamTrimResult>("trim_ram"),
  runQuickDiagnostics: () => invoke<DiagnosticReport>("run_quick_diagnostics"),
  findRunningMatchingApp: (exeNames: string[]) =>
    invoke<string | null>("find_running_matching_app", { exeNames }),
  getAppBandwidth: () => invoke<AppBandwidthEntry[]>("get_app_bandwidth"),
  getTelemetryHistory: (hours = 24) => invoke<HistoryPoint[]>("get_telemetry_history", { hours }),
  clearTelemetryHistory: () => invoke<string>("clear_telemetry_history"),

  scanCleaner: () => invoke<CleanerCategory[]>("scan_cleaner"),
  scanQuickCleanerBytes: () => invoke<number>("scan_quick_cleaner_bytes"),
  runCleaner: (categoryIds: string[]) => invoke<CleanResult>("run_cleaner", { categoryIds }),
  analyzeStorage: (path: string) => invoke<StorageAnalysis>("analyze_storage", { path }),
  findDuplicates: (path: string, minSizeKb: number) =>
    invoke<DuplicateScanResult>("find_duplicates", { path, minSizeKb }),
  scanDevJunk: (path: string) => invoke<DevJunkScanResult>("scan_dev_junk", { path }),
  getInstalledApps: () => invoke<InstalledApp[]>("get_installed_apps"),
  uninstallApp: (uninstallString: string) => invoke<string>("uninstall_app", { uninstallString }),
  moveToTrash: (paths: string[]) => invoke<CleanResult>("move_to_trash", { paths }),
  findFileLocks: (path: string) => invoke<FileLockReport>("find_file_locks", { path }),
  checkWingetUpdates: () => invoke<WingetUpgradeList>("check_winget_updates"),
  upgradeWingetApp: (packageId: string) =>
    invoke<ActionResponse>("upgrade_winget_app", { packageId }),

  runSecurityAudit: () => invoke<SecurityAuditReport>("run_security_audit"),
  getStartupItems: () => invoke<StartupItem[]>("get_startup_items"),
  deleteStartupItem: (id: string) => invoke<string>("delete_startup_item", { id }),
  getNetworkConnections: () => invoke<NetworkConnection[]>("get_network_connections"),
  scanSuspiciousProcesses: () => invoke<SuspiciousProcess[]>("scan_suspicious_processes"),
  runActiveShieldScan: (config: ActiveShieldConfig, manualScan = false) =>
    invoke<ActiveShieldScanResult>("run_active_shield_scan", { config, manualScan }),
  getScheduledTasks: () => invoke<ScheduledTaskItem[]>("get_scheduled_tasks"),
  getPrivacyAccess: () => invoke<PrivacyAccessEntry[]>("get_privacy_access"),
  getNetworkDiagnostics: () => invoke<NetworkDiagnostics>("get_network_diagnostics"),
  getSystemEvents: () => invoke<SystemEventItem[]>("get_system_events"),
  scanFileSecurity: (path: string) =>
    invoke<FileSecurityReport>("scan_file_security", { path }),
  saveVtApiKey: (key: string) => invoke<string>("save_vt_api_key", { key }),
  hasVtApiKey: () => invoke<boolean>("has_vt_api_key"),
  clearVtApiKey: () => invoke<string>("clear_vt_api_key"),
  listFirewallBlocks: () => invoke<FirewallRuleItem[]>("list_firewall_blocks"),
  blockAppFirewall: (exePath: string) => invoke<string>("block_app_firewall", { exePath }),
  unblockAppFirewall: (displayName: string) =>
    invoke<string>("unblock_app_firewall", { displayName }),
  scanLanDevices: () => invoke<LanDevice[]>("scan_lan_devices"),
  inspectHostsFile: () => invoke<HostsReport>("inspect_hosts_file"),
  cleanSuspiciousHosts: () => invoke<ActionResponse>("clean_suspicious_hosts"),
  getDnsStatus: (runBenchmark = true) =>
    invoke<DnsStatusReport>("get_dns_status", { runBenchmark }),
  applyDnsPreset: (interfaceAlias: string, presetId: string) =>
    invoke<ActionResponse>("apply_dns_preset", { interfaceAlias, presetId }),

  getPrivacyTweaks: () => invoke<PrivacyTweakItem[]>("get_privacy_tweaks"),
  setPrivacyTweak: (id: string, harden: boolean) =>
    invoke<string>("set_privacy_tweak", { id, harden }),
  restorePrivacyDefaults: () => invoke<string>("restore_privacy_defaults"),
  applyAllPrivacyTweaks: () => invoke<string>("apply_all_privacy_tweaks"),
  checkGithubUpdates: () => invoke<UpdateCheckResult>("check_github_updates"),
  getGithubCommunityStats: () => invoke<GithubCommunityStats>("get_github_community_stats"),

  getHardwareSpec: () => invoke<HardwareSpec>("get_hardware_spec"),
  getDiskHealth: () => invoke<DiskHealthInfo[]>("get_disk_health"),
  getDeviceDriverHealth: (refresh = false) =>
    invoke<DeviceDriverHealthReport>("get_device_driver_health", { refresh }),
  getRamHealth: (refresh = false) => invoke<RamHealthReport>("get_ram_health", { refresh }),
  getPowerPlans: () => invoke<PowerPlanInfo[]>("get_power_plans"),
  setPowerPlan: (guid: string) => invoke<string>("set_power_plan", { guid }),
  getOemThermalMode: () => invoke<OemThermalState | null>("get_oem_thermal_mode"),
  setOemThermalMode: (modeId: number) => invoke<string>("set_oem_thermal_mode", { modeId }),
  getAutostart: () => invoke<boolean>("get_autostart"),
  setAutostart: (enabled: boolean) => invoke<string>("set_autostart", { enabled }),
  exportHealthReport: (privacyMask?: boolean) =>
    invoke<string>("export_health_report", { privacyMask: privacyMask ?? null }),
  getBatteryHealth: (refresh = false) =>
    invoke<BatteryHealthReport>("get_battery_health", { refresh }),
  getThermalGpuHealth: () => invoke<ThermalGpuHealthReport>("get_thermal_gpu_health"),
  getStabilityReport: () => invoke<StabilityHealthReport>("get_stability_report"),
  getWakeLocks: () => invoke<WakeLockReport>("get_wake_locks"),
  openInExplorer: (path: string) => invoke<string>("open_in_explorer", { path }),
  runQuickAction: (action: string) => invoke<ActionResponse>("run_quick_action", { action }),
  getUserHome: () => invoke<string>("get_user_home"),
  hideToTray: () => invoke<void>("hide_to_tray"),
  toggleWidget: () => invoke<boolean>("toggle_widget"),
  setWidgetVisible: (visible: boolean) => invoke<boolean>("set_widget_visible", { visible }),
  isWidgetVisible: () => invoke<boolean>("is_widget_visible"),
  showMainWindow: () => invoke<void>("show_main_window"),
  setAppLanguage: (language: AppLanguage) => invoke<boolean>("set_app_language", { language }),
  sendNotification: (title: string, body: string) =>
    invoke<void>("send_desktop_notification", { title, body }),

  // Fase 2 — Workbench: Evidence Pack (F1), Baseline & Drift (F2), Audit Trail (F3)
  generateEvidencePack: (options: EvidenceOptions) =>
    invoke<EvidencePackResult>("generate_evidence_pack", { options }),
  listEvidencePacks: () => invoke<EvidencePackSummary[]>("list_evidence_packs"),
  listBaselines: () => invoke<BaselineSummary[]>("list_baselines"),
  createBaseline: (label?: string) =>
    invoke<BaselineSummary>("create_baseline", { label: label?.trim() ? label : null }),
  deleteBaseline: (id: string) => invoke<string>("delete_baseline", { id }),
  diffBaseline: (id: string, targetId?: string | null) =>
    invoke<BaselineDiffReport>("diff_baseline", {
      id,
      targetId: targetId?.trim() ? targetId : null,
    }),
  exportBaselineDiff: (id: string, targetId: string | null, format: "html" | "json") =>
    invoke<string>("export_baseline_diff", { id, targetId, format }),
  getAuditTrail: (params?: {
    month?: string;
    search?: string;
    action?: string;
    limit?: number;
  }) =>
    invoke<AuditLogReport>("get_audit_trail", {
      month: params?.month?.trim() ? params.month : null,
      search: params?.search?.trim() ? params.search : null,
      action: params?.action?.trim() ? params.action : null,
      limit: params?.limit ?? null,
    }),
  exportAuditTrail: (
    params: { month?: string; search?: string; action?: string },
    format: "csv" | "json"
  ) =>
    invoke<string>("export_audit_trail", {
      month: params.month?.trim() ? params.month : null,
      search: params.search?.trim() ? params.search : null,
      action: params.action?.trim() ? params.action : null,
      format,
    }),

  // Fase 3 - F4 Hardening Checklist
  runHardeningChecklist: () => invoke<HardeningReport>("run_hardening_checklist"),
  fixHardeningItem: (id: string) => invoke<HardeningFixResult>("fix_hardening_item", { id }),
  revertHardeningItem: (id: string) =>
    invoke<HardeningFixResult>("revert_hardening_item", { id }),
  saveHardeningReference: (text: string) =>
    invoke<string>("save_hardening_reference", { text }),

  // Fase 3 - F5 Custom Alert Rules
  getAlertRules: () => invoke<AlertRulesConfig>("get_alert_rules"),
  getAlertPresets: () => invoke<AlertRule[]>("get_alert_presets"),
  saveAlertRules: (config: AlertRulesConfig) =>
    invoke<AlertRulesConfig>("save_alert_rules", { config }),

  // Fase 3 - F6 IOC Watchlist Lokal
  getIocWatchlist: () => invoke<IocWatchlist>("get_ioc_watchlist"),
  importIocFile: (path: string) => invoke<IocImportResult>("import_ioc_file", { path }),
  removeIocEntry: (id: string) => invoke<IocWatchlist>("remove_ioc_entry", { id }),
  clearIocWatchlist: () => invoke<string>("clear_ioc_watchlist"),
  scanIocWatchlist: () => invoke<IocScanReport>("scan_ioc_watchlist"),

  // Fase 3 - F7 Template Laporan & CSV
  getReportTemplate: () => invoke<ReportTemplate>("get_report_template"),
  saveReportTemplate: (template: ReportTemplate) =>
    invoke<ReportTemplate>("save_report_template", { template }),
  exportProcessesCsv: () => invoke<string>("export_processes_csv"),
  exportConnectionsCsv: () => invoke<string>("export_connections_csv"),
  exportStartupCsv: () => invoke<string>("export_startup_csv"),

  // R8 - Scan Folder (Snapshot + Diff)
  scanFolderSnapshot: (path: string) => invoke<FolderSnapshot>("scan_folder_snapshot", { path }),
  listFolderSnapshots: () => invoke<FolderSnapshotSummary[]>("list_folder_snapshots"),
  diffFolderSnapshot: (id: string) => invoke<FolderDiffReport>("diff_folder_snapshot", { id }),
  deleteFolderSnapshot: (id: string) => invoke<void>("delete_folder_snapshot", { id }),

  // R9 - Riwayat Alert (Notification Center)
  getAlertHistory: (limit?: number) =>
    invoke<AlertHistoryEntry[]>("get_alert_history", { limit: limit ?? null }),
  clearAlertHistory: () => invoke<void>("clear_alert_history"),

  // R10 - Backup & Restore data SandiDesk
  exportAppBackup: () => invoke<BackupExportResult>("export_app_backup"),
  restoreAppBackup: (path: string) => invoke<BackupRestoreResult>("restore_app_backup", { path }),

  // R11 - Riwayat Perangkat USB (manual, read-only)
  scanUsbHistory: () => invoke<UsbHistoryReport>("scan_usb_history"),

  // Antivirus Scan (Windows Defender) - Quick / Full / Custom + status & riwayat
  startDefenderScan: (scanType: DefenderScanType, path?: string) =>
    invoke<DefenderScanState>("start_defender_scan", { scanType, path: path ?? null }),
  getDefenderScanStatus: () => invoke<DefenderScanState>("get_defender_scan_status"),
  getDefenderScanHistory: () =>
    invoke<DefenderScanHistoryEntry[]>("get_defender_scan_history"),
  getDefenderStatus: () => invoke<DefenderStatus>("get_defender_status"),

  // F8 - Incident Report gabungan (Evidence Pack + Audit Trail + Hardening + Baseline Diff)
  generateIncidentReport: (options: EvidenceOptions) =>
    invoke<IncidentReportResult>("generate_incident_report", { options }),

  pickFolder: async (defaultPath?: string, title?: string): Promise<string | null> => {
    const resolvedTitle =
      title ?? (document.documentElement.lang === "en" ? "Select Folder" : "Pilih Folder");
    const selected = await open({
      directory: true,
      multiple: false,
      defaultPath,
      title: resolvedTitle,
    });
    return typeof selected === "string" ? selected : null;
  },

  pickFile: async (title?: string, extensions?: string[]): Promise<string | null> => {
    const resolvedTitle =
      title ??
      (document.documentElement.lang === "en" ? "Select File to Scan" : "Pilih File untuk Dipindai");
    const selected = await open({
      directory: false,
      multiple: false,
      title: resolvedTitle,
      filters: extensions?.length
        ? [
            {
              name: extensions.map((e) => e.toUpperCase()).join(" / "),
              extensions,
            },
          ]
        : undefined,
    });
    return typeof selected === "string" ? selected : null;
  },

  openExternalUrl: (url: string) => openUrl(url),
};
