import type {
  ActiveShieldScanResult,
  AlertHistoryEntry,
  AlertRule,
  AlertRulesConfig,
  AppBandwidthEntry,
  AppLanguage,
  AuditEntry,
  AuditLogReport,
  BackupExportResult,
  BackupRestoreResult,
  BaselineDiffReport,
  BaselineSummary,
  BatteryHealthReport,
  CleanerCategory,
  CleanResult,
  DefenderScanHistoryEntry,
  DefenderScanState,
  DefenderScanType,
  DefenderStatus,
  DeviceDriverHealthReport,
  DevJunkScanResult,
  DiagnosticReport,
  DiskHealthInfo,
  DnsStatusReport,
  DuplicateScanResult,
  EvidenceOptions,
  EvidencePackResult,
  EvidencePackSummary,
  FileLockReport,
  FileSecurityReport,
  FirewallRuleItem,
  FolderDiffReport,
  FolderSnapshot,
  FolderSnapshotSummary,
  GithubCommunityStats,
  HardeningFixResult,
  HardeningItem,
  HardeningReport,
  HardwareSpec,
  HistoryPoint,
  HostsReport,
  IncidentReportResult,
  InstalledApp,
  IocImportResult,
  IocScanReport,
  IocWatchlist,
  LanDevice,
  NetworkConnection,
  NetworkDiagnostics,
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
} from "../types";

// In-memory state for browser preview mode (Tauri desktop backend is unavailable in web runtime)
let trayTempMode = true;
let trayIconMode: TrayIconMode = "temp";
let closeToTray = true;
let autostart = false;
let widgetVisible = false;
let appLanguage: AppLanguage = "id";
let hasVtKey = false;
let hardeningReference = "Peraturan Internal Pengamanan Workstation v1.0";

let widgetConfig: WidgetRuntimeConfig = {
  style: "classic",
  opacity: 94,
  alwaysOnTop: true,
  clickThrough: false,
  tempUnit: "C",
  theme: "cyan",
  lightMode: false,
  language: "id",
  metrics: {
    cpu: true,
    ram: true,
    gpu: true,
    temp: true,
    net: true,
    disk: true,
    bat: true,
  },
};

const nowIso = () => new Date().toISOString();
const monthKey = () => new Date().toISOString().slice(0, 7);

let processes: ProcessEntry[] = [
  {
    pid: 1042,
    parentPid: 720,
    name: "msedge.exe",
    cpuUsage: 4.8,
    memoryBytes: 684_000_000,
    diskReadBytes: 12_400_000,
    diskWrittenBytes: 3_200_000,
    exePath: "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
    status: "Run",
  },
  {
    pid: 2180,
    parentPid: 1,
    name: "explorer.exe",
    cpuUsage: 1.2,
    memoryBytes: 214_000_000,
    diskReadBytes: 4_100_000,
    diskWrittenBytes: 980_000,
    exePath: "C:\\Windows\\explorer.exe",
    status: "Run",
  },
  {
    pid: 3340,
    parentPid: 720,
    name: "MsMpEng.exe",
    cpuUsage: 2.1,
    memoryBytes: 312_000_000,
    diskReadBytes: 38_000_000,
    diskWrittenBytes: 1_500_000,
    exePath: "C:\\ProgramData\\Microsoft\\Windows Defender\\Platform\\MsMpEng.exe",
    status: "Run",
  },
  {
    pid: 4512,
    parentPid: 720,
    name: "svchost.exe",
    cpuUsage: 0.6,
    memoryBytes: 96_000_000,
    diskReadBytes: 2_300_000,
    diskWrittenBytes: 410_000,
    exePath: "C:\\Windows\\System32\\svchost.exe",
    status: "Run",
  },
  {
    pid: 5120,
    parentPid: 2180,
    name: "sandidesk.exe",
    cpuUsage: 1.5,
    memoryBytes: 148_000_000,
    diskReadBytes: 1_200_000,
    diskWrittenBytes: 640_000,
    exePath: "C:\\Program Files\\SandiDesk\\sandidesk.exe",
    status: "Run",
  },
  {
    pid: 6204,
    parentPid: 2180,
    name: "WindowsTerminal.exe",
    cpuUsage: 0.4,
    memoryBytes: 112_000_000,
    diskReadBytes: 510_000,
    diskWrittenBytes: 120_000,
    exePath: "C:\\Program Files\\WindowsApps\\Microsoft.WindowsTerminal\\WindowsTerminal.exe",
    status: "Run",
  },
];

let startupItems: StartupItem[] = [
  {
    id: "hkcu_securityhealth",
    name: "SecurityHealth",
    command: "C:\\Windows\\System32\\SecurityHealthSystray.exe",
    location: "HKLM\\Software\\Microsoft\\Windows\\CurrentVersion\\Run",
    scope: "Machine",
    canDelete: false,
    impact: "Low",
    impactReason: "System security tray icon",
    enabled: true,
    signatureStatus: "Valid",
    publisher: "Microsoft Corporation",
  },
  {
    id: "hkcu_sandidesk",
    name: "SandiDesk",
    command: "\"C:\\Program Files\\SandiDesk\\sandidesk.exe\" --minimized",
    location: "HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Run",
    scope: "User",
    canDelete: true,
    impact: "Low",
    impactReason: "Lightweight security monitor",
    enabled: true,
    signatureStatus: "Unsigned",
    publisher: "Local Fork",
  },
  {
    id: "hkcu_onedrive",
    name: "OneDrive",
    command: "\"C:\\Users\\Sandiman\\AppData\\Local\\Microsoft\\OneDrive\\OneDrive.exe\" /background",
    location: "HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Run",
    scope: "User",
    canDelete: true,
    impact: "Medium",
    impactReason: "Cloud sync service at sign-in",
    enabled: false,
    signatureStatus: "Valid",
    publisher: "Microsoft Corporation",
  },
];

let firewallRules: FirewallRuleItem[] = [
  {
    displayName: "SandiDesk Block - sample-blocked.exe",
    program: "C:\\Temp\\sample-blocked.exe",
    direction: "Outbound",
    enabled: true,
  },
];

let privacyTweaks: PrivacyTweakItem[] = [
  {
    id: "telemetry_diag",
    title: "Windows Telemetry (DiagTrack)",
    description: "Batasi pengiriman data diagnostik Windows ke minimum.",
    isHardened: true,
    statusLabel: "Hardened",
    category: "telemetry",
  },
  {
    id: "advertising_id",
    title: "Advertising ID",
    description: "Nonaktifkan ID iklan lintas aplikasi di Windows.",
    isHardened: true,
    statusLabel: "Hardened",
    category: "ads",
  },
  {
    id: "copilot_disable",
    title: "Disable Windows Recall / Copilot",
    description: "Nonaktifkan asisten & snapshot lokal yang tidak diperlukan.",
    isHardened: false,
    statusLabel: "Default",
    category: "privacy",
  },
  {
    id: "smb_v1",
    title: "Disable SMBv1 Protocol",
    description: "Cegah protokol lama yang rentan terhadap lateral movement.",
    isHardened: true,
    statusLabel: "Hardened",
    category: "security",
  },
];

let powerPlans: PowerPlanInfo[] = [
  { guid: "381b4222-f694-41f0-9685-ff5bb260df2e", name: "Balanced", isActive: true, kind: "balanced" },
  { guid: "8c5e7fda-e8bf-4a96-9a85-a6e23a8c635c", name: "High performance", isActive: false, kind: "performance" },
  { guid: "a1841308-3541-4fab-bc81-f71556f20b4a", name: "Power saver", isActive: false, kind: "saver" },
];

let hardeningItems: HardeningItem[] = [
  {
    id: "uac",
    category: "Akun & Akses",
    title: "User Account Control (UAC)",
    description: "Memastikan UAC aktif untuk mencegah eskalasi diam-diam.",
    status: "ok",
    current: "Enabled (Level 2)",
    recommendation: "Pertahankan aktif.",
    fixable: false,
    revertible: false,
    reference: "CIS 2.3.17",
  },
  {
    id: "defender_rtp",
    category: "Proteksi Endpoint",
    title: "Windows Defender Real-Time Protection",
    description: "Memastikan perlindungan real-time Microsoft Defender aktif.",
    status: "ok",
    current: "Enabled",
    recommendation: "Pertahankan aktif.",
    fixable: false,
    revertible: false,
    reference: "CIS 18.9.47",
  },
  {
    id: "firewall",
    category: "Jaringan",
    title: "Windows Firewall (Semua Profil)",
    description: "Memastikan firewall aktif untuk Domain, Private, dan Public.",
    status: "ok",
    current: "Domain/Private/Public ON",
    recommendation: "Pertahankan aktif.",
    fixable: false,
    revertible: false,
    reference: "CIS 9.1",
  },
  {
    id: "autorun",
    category: "Perangkat & Media",
    title: "Nonaktifkan AutoRun / AutoPlay",
    description: "Mencegah eksekusi otomatis dari media eksternal USB.",
    status: "recommend",
    current: "Default (Allow)",
    recommendation: "Set NoDriveTypeAutoRun = 0xFF.",
    fixable: true,
    revertible: false,
    reference: "CIS 18.9.8",
  },
  {
    id: "rdp_nla",
    category: "Jaringan",
    title: "RDP Network Level Authentication",
    description: "Mewajibkan autentikasi tingkat jaringan untuk Remote Desktop.",
    status: "ok",
    current: "Required",
    recommendation: "Pertahankan aktif.",
    fixable: false,
    revertible: false,
    reference: "CIS 18.9.65",
  },
  {
    id: "smbv1",
    category: "Jaringan",
    title: "SMBv1 Nonaktif",
    description: "Menonaktifkan protokol SMBv1 yang usang.",
    status: "ok",
    current: "Disabled",
    recommendation: "Pertahankan nonaktif.",
    fixable: false,
    revertible: false,
    reference: "CIS 18.3.3",
  },
];

let auditEntries: AuditEntry[] = [
  {
    ts: nowIso(),
    action: "app.start",
    target: "SandiDesk",
    paramsSummary: "mode=web-preview",
    result: "ok",
    elevated: false,
    appVersion: "3.2.0",
  },
  {
    ts: new Date(Date.now() - 120_000).toISOString(),
    action: "security.audit",
    target: "local-host",
    paramsSummary: "profile=default",
    result: "ok (score=88)",
    elevated: false,
    appVersion: "3.2.0",
  },
];

const addAudit = (action: string, target: string, paramsSummary: string, result = "ok") => {
  auditEntries.unshift({
    ts: nowIso(),
    action,
    target,
    paramsSummary,
    result,
    elevated: false,
    appVersion: "3.2.0",
  });
};

let baselines: BaselineSummary[] = [
  {
    id: "base-initial-01",
    label: "Baseline Awal Workstation",
    createdAt: new Date(Date.now() - 86_400_000).toISOString(),
    hostname: "SANDIDESK-PREVIEW",
    appVersion: "3.2.0",
    sizeBytes: 42_810,
    counts: {
      startup: 3,
      scheduledTasks: 2,
      hostsEntries: 2,
      listeningPorts: 5,
      firewallRules: 1,
      installedApps: 4,
      privacyTweaks: 4,
      securityChecks: 6,
    },
    failedCategories: [],
    warnings: [],
  },
];

let evidencePacks: EvidencePackSummary[] = [];

const alertPresets: AlertRule[] = [
  {
    id: "preset-cpu-high",
    name: "CPU Tinggi Berkelanjutan",
    enabled: true,
    kind: "cpu",
    threshold: 90,
    durationSecs: 15,
    cooldownSecs: 300,
    actions: { toast: true, audit: true, notify: false, sound: false },
  },
  {
    id: "preset-ram-high",
    name: "RAM Mendekati Penuh",
    enabled: true,
    kind: "ram",
    threshold: 88,
    durationSecs: 15,
    cooldownSecs: 300,
    actions: { toast: true, audit: true, notify: false, sound: false },
  },
  {
    id: "preset-hosts-changed",
    name: "Perubahan File Hosts",
    enabled: true,
    kind: "hostsChanged",
    threshold: null,
    durationSecs: 0,
    cooldownSecs: 60,
    actions: { toast: true, audit: true, notify: true, sound: false },
  },
];

let alertRulesConfig: AlertRulesConfig = {
  schema: 1,
  enabled: true,
  rules: alertPresets.map((r) => ({ ...r, actions: { ...r.actions } })),
};

let alertHistoryLog: AlertHistoryEntry[] = [
  {
    ts: nowIso(),
    ruleId: "preset-ram-high",
    ruleName: "RAM Mendekati Penuh",
    kind: "ram",
    severity: "info",
    message: "Pratinjau browser aktif — data telemetri lokal disimulasikan di memori.",
  },
];

let iocWatchlist: IocWatchlist = {
  schema: 1,
  updatedAt: nowIso(),
  entries: [
    {
      id: "ioc-demo-1",
      sha256: "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855",
      filename: "suspicious-dropper.exe",
      port: 4444,
      remoteIp: "198.51.100.42",
      note: "Contoh entri watchlist IOC lokal (RFC 5737 test IP)",
      source: "sample-seed",
      addedAt: nowIso(),
    },
  ],
};

let reportTemplate: ReportTemplate = {
  organization: "Tim Sandiman Internal",
  unit: "Operasi Keamanan Endpoint",
  examiner: "Analis Preview",
  reference: "SOP-IR-01",
  footerNote: "Laporan dibuat lokal di SandiDesk (Mode Pratinjau Web).",
};

let folderSnapshots: FolderSnapshotSummary[] = [];

let defenderScanState: DefenderScanState = {
  running: false,
  scanType: "quick",
  target: null,
  startedAt: null,
  finishedAt: null,
  exitCode: 0,
  outcome: "idle",
  message: "Siap menjalankan simulasi pemindaian di mode pratinjau browser.",
  output: [],
};

let defenderScanHistory: DefenderScanHistoryEntry[] = [
  {
    id: "def-hist-1",
    scanType: "quick",
    target: null,
    startedAt: new Date(Date.now() - 7_200_000).toISOString(),
    finishedAt: new Date(Date.now() - 7_020_000).toISOString(),
    exitCode: 0,
    outcome: "clean",
    message: "Tidak ditemukan ancaman.",
  },
];

function buildSnapshot(): SystemSnapshot {
  const t = Date.now() / 1000;
  const cpuUsage = Math.round((24 + Math.sin(t / 3) * 10 + Math.cos(t / 7) * 5) * 10) / 10;
  const memTotal = 16 * 1024 ** 3;
  const memPct = Math.round((56 + Math.sin(t / 8) * 6) * 10) / 10;
  const memUsed = Math.round((memTotal * memPct) / 100);
  const netRx = Math.max(12_000, Math.round(180_000 + Math.sin(t / 2) * 120_000));
  const netTx = Math.max(4_000, Math.round(45_000 + Math.cos(t / 2.5) * 30_000));
  const diskRead = Math.max(0, Math.round(4_200_000 + Math.sin(t / 4) * 3_000_000));
  const diskWrite = Math.max(0, Math.round(1_800_000 + Math.cos(t / 5) * 1_100_000));

  return {
    timestamp: Date.now(),
    hostname: "SANDIDESK-PREVIEW",
    osVersion: "Windows 11 Pro 24H2 (Web Preview)",
    kernelVersion: "10.0.26100",
    uptimeSecs: Math.floor(14_820 + (t % 10_000)),
    username: "sandiman",
    isAdmin: false,
    cpuBrand: "Intel Core i7-1365U (Simulated)",
    cpuUsage,
    cpuFrequencyMhz: 3150 + Math.round(Math.sin(t) * 280),
    cpuCores: Array.from({ length: 8 }, (_, i) =>
      Math.max(4, Math.min(98, Math.round((cpuUsage + Math.sin(t + i) * 14) * 10) / 10))
    ),
    physicalCores: 8,
    memoryTotal: memTotal,
    memoryUsed: memUsed,
    memoryAvailable: memTotal - memUsed,
    memoryPercent: memPct,
    swapTotal: 4 * 1024 ** 3,
    swapUsed: 640 * 1024 ** 2,
    disks: [
      {
        name: "OS (Preview)",
        mountPoint: "C:\\",
        fileSystem: "NTFS",
        kind: "SSD",
        totalSpace: 512 * 1024 ** 3,
        availableSpace: 218 * 1024 ** 3,
        usedSpace: 294 * 1024 ** 3,
        usedPercent: 57.4,
        isRemovable: false,
      },
      {
        name: "DATA",
        mountPoint: "D:\\",
        fileSystem: "NTFS",
        kind: "SSD",
        totalSpace: 256 * 1024 ** 3,
        availableSpace: 164 * 1024 ** 3,
        usedSpace: 92 * 1024 ** 3,
        usedPercent: 35.9,
        isRemovable: false,
      },
    ],
    diskReadBytesPerSec: diskRead,
    diskWriteBytesPerSec: diskWrite,
    netRxBytesPerSec: netRx,
    netTxBytesPerSec: netTx,
    netTotalRx: 1_840_000_000,
    netTotalTx: 420_000_000,
    processCount: processes.length + 142,
    battery: {
      percent: 82,
      status: "Charging",
      isCharging: true,
      estimatedMinutes: 48,
    },
    gpu: {
      name: "Intel Iris Xe Graphics",
      utilizationPercent: Math.round((12 + Math.abs(Math.sin(t / 4)) * 18) * 10) / 10,
      memoryUsedMb: 920,
      memoryTotalMb: 4096,
      temperatureC: 48 + Math.round(Math.sin(t / 6) * 3),
      source: "preview",
    },
    temperatures: [
      { label: "CPU Package", celsius: Math.round(52 + Math.sin(t / 5) * 4) },
      { label: "SSD NVMe", celsius: 39 },
    ],
    topProcesses: processes.slice(0, 5),
  };
}

export async function mockInvoke(
  cmd: string,
  args: Record<string, unknown> = {}
): Promise<unknown> {
  switch (cmd) {
    case "get_system_snapshot":
      return buildSnapshot();
    case "set_tray_temp_mode":
      trayTempMode = Boolean(args.enabled);
      return trayTempMode;
    case "set_tray_icon_mode":
      trayIconMode = (args.mode as TrayIconMode) || "temp";
      return trayIconMode;
    case "get_tray_temp_mode":
      return trayTempMode;
    case "set_close_to_tray":
      closeToTray = Boolean(args.enabled);
      return closeToTray;
    case "configure_widget":
      widgetConfig = { ...widgetConfig, ...((args.config as Partial<WidgetRuntimeConfig>) || {}) };
      return true;
    case "get_widget_config":
      return widgetConfig;
    case "get_processes":
      return [...processes];
    case "kill_process": {
      const pid = Number(args.pid);
      processes = processes.filter((p) => p.pid !== pid);
      addAudit("process.kill", String(pid), "preview=true");
      return `Proses PID ${pid} dihentikan (simulasi pratinjau).`;
    }
    case "kill_app_by_name": {
      const name = String(args.name || "");
      processes = processes.filter((p) => p.name.toLowerCase() !== name.toLowerCase());
      return `Aplikasi ${name} dihentikan (simulasi pratinjau).`;
    }
    case "trim_ram": {
      const res: RamTrimResult = {
        freedBytes: 420_000_000,
        trimmedProcesses: 18,
        beforePercent: 58,
        afterPercent: 51,
      };
      return res;
    }
    case "run_quick_diagnostics": {
      const report: DiagnosticReport = {
        healthScore: 91,
        verdict: appLanguage === "en" ? "System Healthy (Preview)" : "Sistem Sehat (Pratinjau)",
        summary:
          appLanguage === "en"
            ? "Simulated quick check complete. Native Windows telemetry requires the desktop build."
            : "Pemeriksaan cepat selesai (simulasi). Telemetri Windows asli memerlukan aplikasi desktop.",
        cpuUsage: 24.5,
        ramPercent: 56.2,
        maxTempC: 54,
        diskIoMbps: 6.4,
        generatedAt: nowIso(),
        findings: [
          {
            id: "diag-ok-1",
            severity: "ok",
            category: "cpu",
            title: "Beban CPU Normal",
            explanation: "Penggunaan prosesor stabil di bawah ambang peringatan.",
            actionId: null,
            actionLabel: null,
            actionTarget: null,
          },
          {
            id: "diag-ok-2",
            severity: "ok",
            category: "ram",
            title: "Memori Tersedia Cukup",
            explanation: "Lebih dari 40% RAM fisik tersedia.",
            actionId: null,
            actionLabel: null,
            actionTarget: null,
          },
        ],
      };
      return report;
    }
    case "find_running_matching_app":
      return null;
    case "get_app_bandwidth": {
      const bw: AppBandwidthEntry[] = [
        {
          name: "msedge.exe",
          exePath: "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
          pids: [1042],
          activeConnections: 6,
          bytesPerSec: 128_000,
          totalBytes: 142_000_000,
          remoteHosts: ["13.107.21.200:443"],
        },
        {
          name: "svchost.exe",
          exePath: "C:\\Windows\\System32\\svchost.exe",
          pids: [4512],
          activeConnections: 2,
          bytesPerSec: 8_400,
          totalBytes: 12_500_000,
          remoteHosts: ["20.190.159.0:443"],
        },
      ];
      return bw;
    }
    case "get_telemetry_history": {
      const hours = Number(args.hours || 24);
      const count = Math.min(48, Math.max(12, hours));
      const now = Date.now();
      const pts: HistoryPoint[] = Array.from({ length: count }, (_, i) => ({
        timestamp: now - (count - i) * 1800_000,
        cpuPercent: Math.round(18 + Math.sin(i / 2) * 12 + (i % 5) * 2),
        ramPercent: Math.round(50 + Math.cos(i / 3) * 8),
        gpuPercent: Math.round(10 + Math.abs(Math.sin(i / 3)) * 16),
        netBytesPerSec: Math.round(90_000 + Math.abs(Math.cos(i)) * 240_000),
        diskBytesPerSec: Math.round(2_000_000 + Math.abs(Math.sin(i)) * 4_500_000),
      }));
      return pts;
    }
    case "clear_telemetry_history":
      return "Riwayat telemetri dibersihkan (simulasi).";
    case "scan_cleaner": {
      const cats: CleanerCategory[] = [
        {
          id: "user_temp",
          name: "Windows Temp Files",
          description: "File sementara pengguna (>24 jam).",
          paths: ["C:\\Users\\Sandiman\\AppData\\Local\\Temp"],
          sizeBytes: 342_000_000,
          fileCount: 412,
          requiresAdmin: false,
          riskLevel: "low",
          group: "system",
        },
        {
          id: "browser_cache",
          name: "Browser Cache",
          description: "Cache browser yang aman dibersihkan.",
          paths: ["C:\\Users\\Sandiman\\AppData\\Local\\Microsoft\\Edge\\Cache"],
          sizeBytes: 218_000_000,
          fileCount: 685,
          requiresAdmin: false,
          riskLevel: "low",
          group: "system",
        },
        {
          id: "npm_cache",
          name: "npm Cache",
          description: "Cache paket JavaScript lokal.",
          paths: ["C:\\Users\\Sandiman\\AppData\\Local\\npm-cache"],
          sizeBytes: 156_000_000,
          fileCount: 240,
          requiresAdmin: false,
          riskLevel: "low",
          group: "developer",
        },
      ];
      return cats;
    }
    case "scan_quick_cleaner_bytes":
      return 716_000_000;
    case "run_cleaner": {
      const res: CleanResult = {
        freedBytes: 560_000_000,
        deletedFiles: 842,
        skippedFiles: 12,
        details: ["Pembersihan selesai (simulasi pratinjau web)."],
      };
      addAudit("cleaner.run", "temp", `freed=${res.freedBytes}`);
      return res;
    }
    case "analyze_storage": {
      const rootPath = String(args.path || "C:\\Users\\Sandiman");
      const analysis: StorageAnalysis = {
        rootPath,
        totalBytes: 42_000_000_000,
        totalFiles: 12_480,
        totalDirs: 1_240,
        elapsedMs: 184,
        topChildren: [
          { name: "Documents", path: `${rootPath}\\Documents`, sizeBytes: 14_000_000_000, fileCount: 2410, isDir: true, percent: 33.3 },
          { name: "Downloads", path: `${rootPath}\\Downloads`, sizeBytes: 11_000_000_000, fileCount: 820, isDir: true, percent: 26.2 },
          { name: "Projects", path: `${rootPath}\\Projects`, sizeBytes: 10_000_000_000, fileCount: 7850, isDir: true, percent: 23.8 },
          { name: "Pictures", path: `${rootPath}\\Pictures`, sizeBytes: 7_000_000_000, fileCount: 1400, isDir: true, percent: 16.7 },
        ],
        largestFiles: [
          { name: "archive-q4.zip", path: `${rootPath}\\Downloads\\archive-q4.zip`, sizeBytes: 2_400_000_000, fileCount: 1, isDir: false, percent: 5.7 },
          { name: "vm-lab.vhdx", path: `${rootPath}\\Documents\\vm-lab.vhdx`, sizeBytes: 1_900_000_000, fileCount: 1, isDir: false, percent: 4.5 },
        ],
      };
      return analysis;
    }
    case "find_duplicates": {
      const dup: DuplicateScanResult = {
        rootPath: String(args.path || "C:\\Users\\Sandiman"),
        scannedFiles: 1_420,
        totalWastedBytes: 48_000_000,
        elapsedMs: 210,
        groups: [],
      };
      return dup;
    }
    case "scan_dev_junk": {
      const dev: DevJunkScanResult = {
        rootPath: String(args.path || "C:\\Users\\Sandiman\\Projects"),
        totalBytes: 1_240_000_000,
        elapsedMs: 145,
        items: [
          {
            path: "C:\\Users\\Sandiman\\Projects\\sample-app\\node_modules",
            projectName: "sample-app",
            kind: "node_modules",
            sizeBytes: 420_000_000,
            modifiedDaysAgo: 28,
          },
        ],
      };
      return dev;
    }
    case "get_installed_apps": {
      const apps: InstalledApp[] = [
        { name: "SandiDesk", publisher: "Local Fork", version: "3.2.0", installDate: "2026-01-15", sizeKb: 48_000, uninstallString: "", installLocation: "C:\\Program Files\\SandiDesk" },
        { name: "Microsoft Edge", publisher: "Microsoft Corporation", version: "132.0", installDate: "2025-11-02", sizeKb: 640_000, uninstallString: "", installLocation: "C:\\Program Files (x86)\\Microsoft\\Edge" },
        { name: "Visual Studio Code", publisher: "Microsoft Corporation", version: "1.96.2", installDate: "2025-12-10", sizeKb: 380_000, uninstallString: "", installLocation: "C:\\Users\\Sandiman\\AppData\\Local\\Programs\\Microsoft VS Code" },
        { name: "7-Zip", publisher: "Igor Pavlov", version: "24.09", installDate: "2025-09-18", sizeKb: 5_200, uninstallString: "", installLocation: "C:\\Program Files\\7-Zip" },
      ];
      return apps;
    }
    case "uninstall_app":
      return "Uninstall dinonaktifkan di mode pratinjau browser.";
    case "move_to_trash":
      return { freedBytes: 0, deletedFiles: 0, skippedFiles: 0, details: ["Simulasi move_to_trash di browser."] } satisfies CleanResult;
    case "find_file_locks": {
      const rep: FileLockReport = {
        targetPath: String(args.path || "C:\\Temp"),
        isDir: true,
        scannedFiles: 32,
        truncated: false,
        elapsedMs: 12,
        lockers: [],
      };
      return rep;
    }
    case "check_winget_updates": {
      const list: WingetUpgradeList = {
        wingetAvailable: true,
        wingetVersion: "1.9.25200",
        elapsedMs: 320,
        message: "Simulasi pratinjau browser — tidak ada pembaruan dijalankan.",
        apps: [],
      };
      return list;
    }
    case "upgrade_winget_app":
      return { ok: true, message: "Upgrade winget disimulasikan di mode browser.", output: null };
    case "run_security_audit": {
      const audit: SecurityAuditReport = {
        score: 88,
        isAdmin: false,
        checkedAt: nowIso(),
        checks: [
          { id: "defender", title: "Microsoft Defender", status: "ok", summary: "Aktif & mutakhir", detail: "Real-time protection aktif (simulasi)." },
          { id: "firewall", title: "Windows Firewall", status: "ok", summary: "Semua profil aktif", detail: "Domain, Private, dan Public aktif." },
          { id: "uac", title: "UAC", status: "ok", summary: "Aktif", detail: "Prompt elevasi administrator aktif." },
          { id: "bitlocker", title: "BitLocker", status: "warning", summary: "Perlu verifikasi", detail: "Status enkripsi disk memerlukan hak Administrator di desktop." },
        ],
      };
      return audit;
    }
    case "get_startup_items":
      return [...startupItems];
    case "delete_startup_item": {
      const id = String(args.id || "");
      startupItems = startupItems.filter((item) => item.id !== id);
      addAudit("startup.delete", id, "preview=true");
      return `Startup item ${id} dihapus (simulasi).`;
    }
    case "get_network_connections": {
      const conns: NetworkConnection[] = [
        { protocol: "TCP", localAddress: "192.168.1.24", localPort: "54112", remoteAddress: "13.107.21.200", remotePort: "443", state: "ESTABLISHED", pid: 1042, processName: "msedge.exe", iocMatches: [] },
        { protocol: "TCP", localAddress: "127.0.0.1", localPort: "3000", remoteAddress: "0.0.0.0", remotePort: "0", state: "LISTENING", pid: 5120, processName: "sandidesk.exe", iocMatches: [] },
        { protocol: "TCP", localAddress: "192.168.1.24", localPort: "54188", remoteAddress: "20.190.159.0", remotePort: "443", state: "ESTABLISHED", pid: 4512, processName: "svchost.exe", iocMatches: [] },
      ];
      return conns;
    }
    case "scan_suspicious_processes":
      return [] as SuspiciousProcess[];
    case "run_active_shield_scan": {
      const res: ActiveShieldScanResult = {
        alerts: [],
        gatewayIp: "192.168.1.1",
        gatewayMac: "00:1A:2B:3C:4D:5E",
        hostsHash: "e3b0c44298fc1c14",
        scannedProcesses: processes.length,
        scannedConnections: 3,
        scanDurationMs: 28,
      };
      return res;
    }
    case "get_scheduled_tasks": {
      const tasks: ScheduledTaskItem[] = [
        { name: "WindowsDefenderScheduledScan", taskPath: "\\Microsoft\\Windows\\Windows Defender\\", state: "Ready", execute: "MpCmdRun.exe", arguments: "Scan -ScheduleJob", author: "Microsoft Corporation" },
        { name: "OneDrive Standalone Update", taskPath: "\\", state: "Disabled", execute: "OneDriveStandaloneUpdater.exe", arguments: "", author: "Microsoft Corporation" },
      ];
      return tasks;
    }
    case "get_privacy_access": {
      const access: PrivacyAccessEntry[] = [
        { device: "Camera", appName: "Windows Camera", appPath: "C:\\Windows\\SystemApps\\Camera", isActiveNow: false, lastUsedAt: new Date(Date.now() - 86_400_000).toISOString() },
        { device: "Microphone", appName: "Microsoft Teams", appPath: "C:\\Users\\Sandiman\\AppData\\Local\\Microsoft\\Teams", isActiveNow: false, lastUsedAt: new Date(Date.now() - 14_400_000).toISOString() },
      ];
      return access;
    }
    case "get_network_diagnostics": {
      const net: NetworkDiagnostics = {
        wifiConnected: true,
        ssid: "Lab-Workstation (Preview)",
        signalPercent: 86,
        radioType: "802.11ax",
        rxMbps: "866",
        txMbps: "720",
        gateway: "192.168.1.1",
        dnsServers: ["1.1.1.1", "9.9.9.9"],
        pingCloudflareMs: 14,
        pingGoogleMs: 19,
      };
      return net;
    }
    case "get_system_events": {
      const events: SystemEventItem[] = [
        { time: nowIso(), logName: "System", level: "Information", provider: "Kernel-General", eventId: 12, message: "Operating system started (web preview simulation)." },
        { time: new Date(Date.now() - 300_000).toISOString(), logName: "Security", level: "Information", provider: "Windows Defender", eventId: 1001, message: "Antivirus scan finished cleanly." },
      ];
      return events;
    }
    case "scan_file_security": {
      const path = String(args.path || "C:\\Temp\\sample.bin");
      const fileName = path.split(/[/\\]/).pop() || "sample.bin";
      const rep: FileSecurityReport = {
        path,
        fileName,
        sizeBytes: 128_450,
        md5: "d41d8cd98f00b204e9800998ecf8427e",
        sha1: "da39a3ee5e6b4b0d3255bfef95601890afd80709",
        sha256: "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855",
        blake3: "af1349b9f5f9a1a6a0404dea36dcc9499bcb25c9adc112b7cc9a93cae41f3262",
        signatureStatus: "Valid",
        signer: "Microsoft Corporation (Simulated)",
        virustotalUrl: "https://www.virustotal.com/gui/file/e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855",
        iocMatches: [],
        vtResult: null,
      };
      return rep;
    }
    case "save_vt_api_key":
      hasVtKey = true;
      return "API key disimpan sementara di memori sesi.";
    case "has_vt_api_key":
      return hasVtKey;
    case "clear_vt_api_key":
      hasVtKey = false;
      return "API key dihapus.";
    case "list_firewall_blocks":
      return [...firewallRules];
    case "block_app_firewall": {
      const exePath = String(args.exePath || "");
      const name = exePath.split(/[/\\]/).pop() || "app.exe";
      firewallRules.push({ displayName: `SandiDesk Block - ${name}`, program: exePath, direction: "Outbound", enabled: true });
      addAudit("firewall.block", exePath, "outbound");
      return `Aturan blokir ditambahkan untuk ${name} (simulasi).`;
    }
    case "unblock_app_firewall": {
      const displayName = String(args.displayName || "");
      firewallRules = firewallRules.filter((r) => r.displayName !== displayName);
      return `Aturan ${displayName} dihapus (simulasi).`;
    }
    case "scan_lan_devices": {
      const devs: LanDevice[] = [
        { ip: "192.168.1.1", mac: "00:1A:2B:3C:4D:5E", entryType: "Dynamic", interfaceIp: "192.168.1.24" },
        { ip: "192.168.1.24", mac: "AA:BB:CC:DD:EE:01", entryType: "Local", interfaceIp: "192.168.1.24" },
      ];
      return devs;
    }
    case "inspect_hosts_file": {
      const report: HostsReport = {
        hostsPath: "C:\\Windows\\System32\\drivers\\etc\\hosts",
        totalEntries: 2,
        localCount: 2,
        adblockCount: 0,
        suspiciousCount: 0,
        isAdmin: false,
        entries: [
          { lineNumber: 1, ip: "127.0.0.1", domains: ["localhost"], classification: "local", reason: "Loopback default" },
          { lineNumber: 2, ip: "::1", domains: ["localhost"], classification: "local", reason: "IPv6 loopback default" },
        ],
      };
      return report;
    }
    case "clean_suspicious_hosts":
      return { ok: true, message: "Tidak ada entri mencurigakan di file hosts.", output: null };
    case "get_dns_status": {
      const dns: DnsStatusReport = {
        isAdmin: false,
        elapsedMs: 42,
        adapters: [
          { alias: "Wi-Fi", description: "Intel Wi-Fi 6E AX211", currentDns: ["1.1.1.1", "9.9.9.9"], activePresetId: "cloudflare" },
        ],
        presets: [
          { id: "cloudflare", name: "Cloudflare", tagline: "Cepat & privat", primary: "1.1.1.1", secondary: "1.0.0.1", latencyMs: 14, isFastest: true },
          { id: "quad9", name: "Quad9", tagline: "Blokir domain berbahaya", primary: "9.9.9.9", secondary: "149.112.112.112", latencyMs: 18, isFastest: false },
          { id: "adguard", name: "AdGuard DNS", tagline: "Blokir pelacak & iklan", primary: "94.140.14.14", secondary: "94.140.15.15", latencyMs: 24, isFastest: false },
        ],
      };
      return dns;
    }
    case "apply_dns_preset":
      return { ok: true, message: "Preset DNS diperbarui (simulasi pratinjau).", output: null };
    case "get_privacy_tweaks":
      return [...privacyTweaks];
    case "set_privacy_tweak": {
      const id = String(args.id || "");
      const harden = Boolean(args.harden);
      privacyTweaks = privacyTweaks.map((t) =>
        t.id === id ? { ...t, isHardened: harden, statusLabel: harden ? "Hardened" : "Default" } : t
      );
      return `Pengaturan privasi ${id} diperbarui (simulasi).`;
    }
    case "restore_privacy_defaults":
      privacyTweaks = privacyTweaks.map((t) => ({ ...t, isHardened: false, statusLabel: "Default" }));
      return "Semua pengaturan privasi dikembalikan ke default (simulasi).";
    case "apply_all_privacy_tweaks":
      privacyTweaks = privacyTweaks.map((t) => ({ ...t, isHardened: true, statusLabel: "Hardened" }));
      return "Semua rekomendasi privasi diterapkan (simulasi).";
    case "check_github_updates": {
      const res: UpdateCheckResult = {
        currentVersion: "3.2.0",
        latestVersion: "3.2.0",
        hasUpdate: false,
        releaseUrl: "https://github.com/oneew/mydevice/releases",
        message: "Mode pratinjau web offline — pemeriksaan rilis dinonaktifkan.",
      };
      return res;
    }
    case "get_github_community_stats": {
      const stats: GithubCommunityStats = {
        totalDownloads: 0,
        latestReleaseDownloads: 0,
        latestTag: "v3.2.0",
        releasesCount: 1,
        stars: 0,
      };
      return stats;
    }
    case "get_hardware_spec": {
      const spec: HardwareSpec = {
        computerName: "SANDIDESK-PREVIEW",
        manufacturer: "Simulated Workstation",
        model: "Browser Preview Environment",
        cpu: "Intel Core i7-1365U",
        gpu: ["Intel Iris Xe Graphics"],
        motherboard: "Preview Mainboard",
        bios: "UEFI 2.8",
        ramSummary: "16 GB DDR5 (2x8 GB)",
        osName: "Windows 11 Pro (Simulated)",
        osBuild: "26100",
        ipv4Addresses: ["192.168.1.24"],
        cpuCores: 8,
        cpuThreads: 12,
        cpuBaseMhz: 1800,
        bootMode: "UEFI",
        secureBoot: true,
        tpmPresent: true,
        ramMaxCapacityGb: 64,
        ramSlotsTotal: 2,
        ramSlotsUsed: 2,
      };
      return spec;
    }
    case "get_disk_health": {
      const disks: DiskHealthInfo[] = [
        {
          deviceId: "\\\\.\\PHYSICALDRIVE0",
          friendlyName: "NVMe SSD 512GB (Preview)",
          mediaType: "SSD",
          busType: "NVMe",
          healthStatus: "Healthy",
          sizeGb: 512,
          temperatureC: 39,
          wearPercent: 4,
          powerOnHours: 1420,
          readErrors: 0,
          writeErrors: 0,
          trimEnabled: true,
        },
      ];
      return disks;
    }
    case "get_device_driver_health": {
      const rep: DeviceDriverHealthReport = {
        totalDevices: 118,
        errorCount: 0,
        issues: [],
      };
      return rep;
    }
    case "get_ram_health": {
      const ram: RamHealthReport = {
        totalPhysicalBytes: 16 * 1024 ** 3,
        usedPhysicalBytes: 9 * 1024 ** 3,
        availablePhysicalBytes: 7 * 1024 ** 3,
        standbyCacheBytes: 2.1 * 1024 ** 3,
        freeBytes: 4.9 * 1024 ** 3,
        usedPercent: 56.2,
        commitTotalBytes: 11.2 * 1024 ** 3,
        commitLimitBytes: 20 * 1024 ** 3,
        commitPercent: 56,
        kernelPagedBytes: 420 * 1024 ** 2,
        kernelNonpagedBytes: 260 * 1024 ** 2,
        totalSlots: 2,
        usedSlots: 2,
        channelMode: "Dual Channel",
        speedMhz: 5200,
        memoryType: "DDR5",
        pressureLevel: "normal",
        wheaErrorCount: 0,
        slots: [
          { deviceLocator: "DIMM A", capacityBytes: 8 * 1024 ** 3, speedMhz: 5200, memoryType: "DDR5", formFactor: "SO-DIMM", manufacturer: "Preview", partNumber: "SIM-8G-A", voltageMv: 1100 },
          { deviceLocator: "DIMM B", capacityBytes: 8 * 1024 ** 3, speedMhz: 5200, memoryType: "DDR5", formFactor: "SO-DIMM", manufacturer: "Preview", partNumber: "SIM-8G-B", voltageMv: 1100 },
        ],
      };
      return ram;
    }
    case "get_power_plans":
      return [...powerPlans];
    case "set_power_plan": {
      const guid = String(args.guid || "");
      powerPlans = powerPlans.map((p) => ({ ...p, isActive: p.guid === guid }));
      return "Power plan diubah (simulasi).";
    }
    case "get_oem_thermal_mode":
      return null;
    case "set_oem_thermal_mode":
      return "Mode termal OEM tidak tersedia di mode browser.";
    case "get_autostart":
      return autostart;
    case "set_autostart":
      autostart = Boolean(args.enabled);
      return autostart ? "Autostart diaktifkan (simulasi)." : "Autostart dinonaktifkan (simulasi).";
    case "export_health_report":
      return "C:\\Users\\Sandiman\\Documents\\SandiDesk\\reports\\health-preview.html";
    case "get_battery_health": {
      const bat: BatteryHealthReport = {
        hasBattery: true,
        name: "Li-Ion 54Wh (Preview)",
        status: "Charging",
        chargePercent: 82,
        designCapacityMwh: 54000,
        fullChargeCapacityMwh: 51200,
        healthPercent: 94.8,
        cycleCount: 84,
        powerPlan: powerPlans.find((p) => p.isActive)?.name || "Balanced",
        chargeRateMw: 18500,
        voltageMv: 11850,
        remainingCapacityMwh: 41984,
        powerWatts: 18.5,
        drainLevel: "charging",
        wearHistory: [
          { date: "2026-10-01", healthPercent: 96, fullChargeMwh: 51840 },
          { date: "2026-11-01", healthPercent: 95.4, fullChargeMwh: 51516 },
          { date: "2026-12-01", healthPercent: 94.8, fullChargeMwh: 51200 },
        ],
      };
      return bat;
    }
    case "get_thermal_gpu_health": {
      const rep: ThermalGpuHealthReport = {
        cpuName: "Intel Core i7-1365U (Simulated)",
        cpuBaseMhz: 1800,
        cpuCurrentMhz: 3150,
        gpus: [
          { name: "Intel Iris Xe Graphics", driverVersion: "32.0.101.6129", driverDate: "2026-09-10", driverAgeDays: 109, isOutdated: false, vramMb: 4096 },
        ],
        displays: [
          { adapterName: "Built-in Display", width: 1920, height: 1200, currentRefreshHz: 60, maxRefreshHz: 60, canIncreaseHz: false },
        ],
      };
      return rep;
    }
    case "get_stability_report": {
      const rep: StabilityHealthReport = {
        score: 96,
        bsodCount: 0,
        unexpectedShutdownCount: 0,
        appCrashCount: 1,
        appHangCount: 0,
        periodDays: 30,
        topApps: [],
        recentEvents: [],
      };
      return rep;
    }
    case "get_wake_locks": {
      const rep: WakeLockReport = {
        isAdmin: false,
        requiresAdmin: false,
        activeCount: 0,
        elapsedMs: 14,
        message: "Tidak ada wake lock aktif (simulasi).",
        entries: [],
      };
      return rep;
    }
    case "open_in_explorer":
      return `Simulasi membuka lokasi: ${String(args.path || "")}`;
    case "run_quick_action":
      return { ok: true, message: `Aksi cepat "${String(args.action || "")}" dijalankan (simulasi).`, output: null };
    case "get_user_home":
      return "C:\\Users\\Sandiman";
    case "hide_to_tray":
      return undefined;
    case "toggle_widget":
      widgetVisible = !widgetVisible;
      return widgetVisible;
    case "set_widget_visible":
      widgetVisible = Boolean(args.visible);
      return widgetVisible;
    case "is_widget_visible":
      return widgetVisible;
    case "show_main_window":
      return undefined;
    case "set_app_language":
      appLanguage = args.language === "en" ? "en" : "id";
      return true;
    case "send_desktop_notification":
      return undefined;
    case "generate_evidence_pack": {
      const opts = (args.options as EvidenceOptions) || { caseRef: "CASE-001", examiner: "Analis", organization: "Internal", notes: "", redact: { hostname: false, username: false, serial: false, ipMac: false } };
      const packId = `ev-${Date.now()}`;
      const summary: EvidencePackSummary = {
        packId,
        generatedAt: nowIso(),
        caseRef: opts.caseRef || "CASE-001",
        examiner: opts.examiner || "Analis",
        organization: opts.organization || "Internal",
        directory: `C:\\Users\\Sandiman\\Documents\\SandiDesk\\evidence\\${packId}`,
        manifestSha256: "9f86d081884c7d659a2feaa0c55ad015a3bf4f1b2b0b822cd15d6c15b0f00a08",
        sizeBytes: 84_320,
        redactedFields: [],
      };
      evidencePacks.unshift(summary);
      addAudit("evidence.generate", packId, `case=${summary.caseRef}`);
      const res: EvidencePackResult = {
        packId,
        directory: summary.directory,
        reportPath: `${summary.directory}\\report.html`,
        dataPath: `${summary.directory}\\data.json`,
        manifestPath: `${summary.directory}\\manifest.json`,
        checksumPath: `${summary.directory}\\manifest.sha256`,
        manifestSha256: summary.manifestSha256,
        totalBytes: summary.sizeBytes,
        redactedFields: [],
        warnings: ["Mode pratinjau browser: paket bukti hanya disimulasikan di memori."],
      };
      return res;
    }
    case "list_evidence_packs":
      return [...evidencePacks];
    case "list_baselines":
      return [...baselines];
    case "create_baseline": {
      const id = `base-${Date.now()}`;
      const item: BaselineSummary = {
        id,
        label: String(args.label || `Baseline ${baselines.length + 1}`),
        createdAt: nowIso(),
        hostname: "SANDIDESK-PREVIEW",
        appVersion: "3.2.0",
        sizeBytes: 44_120,
        counts: { startup: startupItems.length, scheduledTasks: 2, hostsEntries: 2, listeningPorts: 3, firewallRules: firewallRules.length, installedApps: 4, privacyTweaks: privacyTweaks.length, securityChecks: 6 },
        failedCategories: [],
        warnings: [],
      };
      baselines.unshift(item);
      addAudit("baseline.create", id, `label=${item.label}`);
      return item;
    }
    case "delete_baseline": {
      const id = String(args.id || "");
      baselines = baselines.filter((b) => b.id !== id);
      return `Baseline ${id} dihapus (simulasi).`;
    }
    case "diff_baseline": {
      const base = baselines.find((b) => b.id === String(args.id || "")) || baselines[0];
      const diff: BaselineDiffReport = {
        baselineId: base?.id || "base-initial-01",
        baselineLabel: base?.label || "Baseline Awal",
        baselineCreatedAt: base?.createdAt || nowIso(),
        baselineHostname: "SANDIDESK-PREVIEW",
        targetId: "current",
        targetLabel: "Kondisi Saat Ini",
        targetCreatedAt: nowIso(),
        targetHostname: "SANDIDESK-PREVIEW",
        comparedToCurrent: true,
        generatedAt: nowIso(),
        hasDrift: false,
        totalAdded: 0,
        totalRemoved: 0,
        totalChanged: 0,
        skippedCategories: 0,
        warnings: [],
        categories: [],
      };
      return diff;
    }
    case "export_baseline_diff":
      return `C:\\Users\\Sandiman\\Documents\\SandiDesk\\reports\\baseline-diff.${String(args.format || "html")}`;
    case "get_audit_trail": {
      const m = monthKey();
      const rep: AuditLogReport = {
        selectedMonth: String(args.month || m),
        availableMonths: [m],
        entries: [...auditEntries],
        totalMatched: auditEntries.length,
        returned: auditEntries.length,
        truncated: false,
        malformedLines: 0,
        actions: Array.from(new Set(auditEntries.map((e) => e.action))),
        filePath: `C:\\Users\\Sandiman\\AppData\\Roaming\\SandiDesk\\audit\\${m}.jsonl`,
      };
      return rep;
    }
    case "export_audit_trail":
      return `C:\\Users\\Sandiman\\Documents\\SandiDesk\\reports\\audit-export.${String(args.format || "csv")}`;
    case "run_hardening_checklist": {
      const counts = {
        ok: hardeningItems.filter((i) => i.status === "ok").length,
        recommend: hardeningItems.filter((i) => i.status === "recommend").length,
        fail: hardeningItems.filter((i) => i.status === "fail").length,
        unknown: hardeningItems.filter((i) => i.status === "unknown").length,
      };
      const rep: HardeningReport = {
        schema: 1,
        generatedAt: nowIso(),
        score: Math.round((counts.ok / Math.max(1, hardeningItems.length)) * 100),
        isAdmin: false,
        counts,
        policyReference: hardeningReference,
        items: [...hardeningItems],
        warnings: ["Mode pratinjau browser: perubahan registry hanya disimulasikan."],
      };
      return rep;
    }
    case "fix_hardening_item": {
      const id = String(args.id || "");
      hardeningItems = hardeningItems.map((i) =>
        i.id === id ? { ...i, status: "ok", current: "Hardened (Preview)", revertible: true } : i
      );
      return { itemId: id, changed: true, message: `Item ${id} diperbaiki (simulasi).`, revertible: true } satisfies HardeningFixResult;
    }
    case "revert_hardening_item": {
      const id = String(args.id || "");
      hardeningItems = hardeningItems.map((i) =>
        i.id === id ? { ...i, status: "recommend", current: "Default (Allow)", revertible: false } : i
      );
      return { itemId: id, changed: true, message: `Item ${id} dikembalikan (simulasi).`, revertible: false } satisfies HardeningFixResult;
    }
    case "save_hardening_reference":
      hardeningReference = String(args.text || "");
      return hardeningReference;
    case "get_alert_rules":
      return alertRulesConfig;
    case "get_alert_presets":
      return alertPresets;
    case "save_alert_rules":
      alertRulesConfig = (args.config as AlertRulesConfig) || alertRulesConfig;
      return alertRulesConfig;
    case "get_ioc_watchlist":
      return iocWatchlist;
    case "import_ioc_file":
      return { added: 0, updated: 0, skipped: 0, total: iocWatchlist.entries.length, warnings: ["Impor file disimulasikan di mode pratinjau."] } satisfies IocImportResult;
    case "remove_ioc_entry": {
      const id = String(args.id || "");
      iocWatchlist = { ...iocWatchlist, updatedAt: nowIso(), entries: iocWatchlist.entries.filter((e) => e.id !== id) };
      return iocWatchlist;
    }
    case "clear_ioc_watchlist":
      iocWatchlist = { schema: 1, updatedAt: nowIso(), entries: [] };
      return "Watchlist IOC dibersihkan (simulasi).";
    case "scan_ioc_watchlist": {
      const rep: IocScanReport = {
        scannedAt: nowIso(),
        processesScanned: processes.length,
        connectionsScanned: 3,
        entries: iocWatchlist.entries.length,
        matches: [],
        warnings: [],
      };
      return rep;
    }
    case "get_report_template":
      return reportTemplate;
    case "save_report_template":
      reportTemplate = (args.template as ReportTemplate) || reportTemplate;
      return reportTemplate;
    case "export_processes_csv":
      return "C:\\Users\\Sandiman\\Documents\\SandiDesk\\reports\\processes.csv";
    case "export_connections_csv":
      return "C:\\Users\\Sandiman\\Documents\\SandiDesk\\reports\\connections.csv";
    case "export_startup_csv":
      return "C:\\Users\\Sandiman\\Documents\\SandiDesk\\reports\\startup.csv";
    case "scan_folder_snapshot": {
      const path = String(args.path || "C:\\Users\\Sandiman\\Documents");
      const snap: FolderSnapshot = {
        id: `snap-${Date.now()}`,
        path,
        label: path.split(/[/\\]/).pop() || "Folder",
        scannedAt: nowIso(),
        fileCount: 24,
        totalBytes: 12_400_000,
        hashed: 24,
        skippedLarge: 0,
        skippedUnreadable: 0,
        truncated: false,
        durationMs: 36,
        files: [],
      };
      folderSnapshots.unshift(snap);
      return snap;
    }
    case "list_folder_snapshots":
      return [...folderSnapshots];
    case "diff_folder_snapshot": {
      const snap = folderSnapshots.find((s) => s.id === String(args.id || "")) || folderSnapshots[0];
      const diff: FolderDiffReport = {
        snapshotId: snap?.id || "snap-0",
        path: snap?.path || "C:\\Users\\Sandiman\\Documents",
        label: snap?.label || "Documents",
        comparedAt: nowIso(),
        filesScanned: 24,
        added: [],
        modified: [],
        removed: [],
        unchanged: 24,
        warnings: [],
      };
      return diff;
    }
    case "delete_folder_snapshot":
      folderSnapshots = folderSnapshots.filter((s) => s.id !== String(args.id || ""));
      return undefined;
    case "get_alert_history":
      return [...alertHistoryLog];
    case "clear_alert_history":
      alertHistoryLog = [];
      return undefined;
    case "export_app_backup":
      return { path: "C:\\Users\\Sandiman\\Documents\\SandiDesk\\backups\\sandidesk-backup.zip", fileCount: 8, totalBytes: 128_400, createdAt: nowIso() } satisfies BackupExportResult;
    case "restore_app_backup":
      return { restored: 8, skipped: 0, warnings: ["Restore disimulasikan di mode pratinjau browser."], safetyBackupPath: null } satisfies BackupRestoreResult;
    case "scan_usb_history": {
      const rep: UsbHistoryReport = {
        schema: 1,
        scannedAt: nowIso(),
        devices: [
          { id: "USBSTOR\\Disk&Ven_SanDisk", name: "SanDisk Ultra USB 3.0", vendor: "SanDisk", product: "Ultra", serial: "SIM-000123", class: "DiskDrive" },
        ],
        exportedPath: "C:\\Users\\Sandiman\\Documents\\SandiDesk\\reports\\usb-history.json",
        warnings: ["Mode pratinjau browser: daftar perangkat USB disimulasikan."],
      };
      return rep;
    }
    case "start_defender_scan": {
      const scanType = (args.scanType as DefenderScanType) || "quick";
      const target = (args.path as string | null) || null;
      const finishedAt = nowIso();
      defenderScanState = {
        running: false,
        scanType,
        target,
        startedAt: finishedAt,
        finishedAt,
        exitCode: 0,
        outcome: "clean",
        message: "Simulasi pemindaian Defender selesai: tidak ada ancaman.",
        output: ["[preview] Simulasi pemindaian selesai tanpa temuan."],
      };
      defenderScanHistory.unshift({
        id: `def-${Date.now()}`,
        scanType,
        target,
        startedAt: finishedAt,
        finishedAt,
        exitCode: 0,
        outcome: "clean",
        message: defenderScanState.message,
      });
      return defenderScanState;
    }
    case "get_defender_scan_status":
      return defenderScanState;
    case "get_defender_scan_history":
      return [...defenderScanHistory];
    case "get_defender_status": {
      const status: DefenderStatus = {
        available: true,
        amServiceEnabled: true,
        antivirusEnabled: true,
        realTimeProtectionEnabled: true,
        tamperProtected: true,
        engineVersion: "1.1.26100.1",
        signatureVersion: "1.421.1024.0",
        signatureAgeDays: 0,
        lastQuickScan: nowIso(),
        lastFullScan: null,
        quickScanAgeDays: 0,
        fullScanAgeDays: null,
        threatCount: 0,
        threats: [],
        message: "Status Defender disimulasikan di mode pratinjau web.",
      };
      return status;
    }
    case "generate_incident_report": {
      const reportId = `inc-${Date.now()}`;
      const res: IncidentReportResult = {
        reportId,
        directory: `C:\\Users\\Sandiman\\Documents\\SandiDesk\\incidents\\${reportId}`,
        htmlPath: `C:\\Users\\Sandiman\\Documents\\SandiDesk\\incidents\\${reportId}\\incident.html`,
        jsonPath: `C:\\Users\\Sandiman\\Documents\\SandiDesk\\incidents\\${reportId}\\incident.json`,
        manifestPath: `C:\\Users\\Sandiman\\Documents\\SandiDesk\\incidents\\${reportId}\\manifest.json`,
        checksumPath: `C:\\Users\\Sandiman\\Documents\\SandiDesk\\incidents\\${reportId}\\manifest.sha256`,
        manifestSha256: "9f86d081884c7d659a2feaa0c55ad015a3bf4f1b2b0b822cd15d6c15b0f00a08",
        totalBytes: 124_800,
        evidencePackId: `ev-${reportId}`,
        evidenceDirectory: `C:\\Users\\Sandiman\\Documents\\SandiDesk\\evidence\\ev-${reportId}`,
        hardeningScore: 83,
        securityScore: 88,
        baselineId: baselines[0]?.id || null,
        baselineHasDrift: false,
        baselineTotalChanges: 0,
        auditCount: auditEntries.length,
        redactedFields: [],
        warnings: ["Mode pratinjau browser: laporan insiden hanya disimulasikan."],
      };
      return res;
    }
    default:
      console.warn(`[SandiDesk web preview] Unhandled invoke command: ${cmd}`);
      return null;
  }
}
