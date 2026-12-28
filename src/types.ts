export interface GpuMetric {
  name: string;
  utilizationPercent: number | null;
  memoryUsedMb: number | null;
  memoryTotalMb: number | null;
  temperatureC: number | null;
  source: string;
}

export interface DiskEntry {
  name: string;
  mountPoint: string;
  fileSystem: string;
  kind: string;
  totalSpace: number;
  availableSpace: number;
  usedSpace: number;
  usedPercent: number;
  isRemovable: boolean;
}

export interface BatteryQuickInfo {
  percent: number;
  status: string;
  isCharging: boolean;
  estimatedMinutes: number | null;
}

export interface TempReading {
  label: string;
  celsius: number;
}

export interface SystemSnapshot {
  timestamp: number;
  hostname: string;
  osVersion: string;
  kernelVersion: string;
  uptimeSecs: number;
  username: string;
  isAdmin: boolean;
  cpuBrand: string;
  cpuUsage: number;
  cpuFrequencyMhz: number;
  cpuCores: number[];
  physicalCores: number;
  memoryTotal: number;
  memoryUsed: number;
  memoryAvailable: number;
  memoryPercent: number;
  swapTotal: number;
  swapUsed: number;
  disks: DiskEntry[];
  diskReadBytesPerSec: number;
  diskWriteBytesPerSec: number;
  netRxBytesPerSec: number;
  netTxBytesPerSec: number;
  netTotalRx: number;
  netTotalTx: number;
  processCount: number;
  battery: BatteryQuickInfo | null;
  gpu: GpuMetric | null;
  temperatures: TempReading[];
  topProcesses: ProcessEntry[];
}

export interface ProcessEntry {
  pid: number;
  parentPid: number | null;
  name: string;
  cpuUsage: number;
  memoryBytes: number;
  diskReadBytes: number;
  diskWrittenBytes: number;
  exePath: string;
  status: string;
}

export interface CleanerCategory {
  id: string;
  name: string;
  description: string;
  paths: string[];
  sizeBytes: number;
  fileCount: number;
  requiresAdmin: boolean;
  riskLevel: string;
  group: "system" | "developer";
}

export interface CleanResult {
  freedBytes: number;
  deletedFiles: number;
  skippedFiles: number;
  details: string[];
}

export interface StorageEntry {
  name: string;
  path: string;
  sizeBytes: number;
  fileCount: number;
  isDir: boolean;
  percent: number;
}

export interface StorageAnalysis {
  rootPath: string;
  totalBytes: number;
  totalFiles: number;
  totalDirs: number;
  elapsedMs: number;
  topChildren: StorageEntry[];
  largestFiles: StorageEntry[];
}

export interface DuplicateGroup {
  hash: string;
  fileSize: number;
  wastedBytes: number;
  files: string[];
}

export interface DuplicateScanResult {
  rootPath: string;
  scannedFiles: number;
  totalWastedBytes: number;
  elapsedMs: number;
  groups: DuplicateGroup[];
}

export interface DevJunkItem {
  path: string;
  projectName: string;
  kind: string;
  sizeBytes: number;
  modifiedDaysAgo: number;
}

export interface DevJunkScanResult {
  rootPath: string;
  totalBytes: number;
  elapsedMs: number;
  items: DevJunkItem[];
}

export interface InstalledApp {
  name: string;
  publisher: string;
  version: string;
  installDate: string;
  sizeKb: number;
  uninstallString: string;
  installLocation: string;
}

export interface SecurityCheckItem {
  id: string;
  title: string;
  status: "ok" | "warning" | "critical" | "unknown";
  summary: string;
  detail: string;
}

export interface SecurityAuditReport {
  score: number;
  isAdmin: boolean;
  checkedAt: string;
  checks: SecurityCheckItem[];
}

export interface StartupItem {
  id: string;
  name: string;
  command: string;
  location: string;
  scope: string;
  canDelete: boolean;
  impact: "High" | "Medium" | "Low";
  impactReason: string;
  enabled: boolean;
  signatureStatus: string;
  publisher: string;
}

export interface NetworkConnection {
  protocol: string;
  localAddress: string;
  localPort: string;
  remoteAddress: string;
  remotePort: string;
  state: string;
  pid: number;
  processName: string;
  iocMatches: string[];
}

export interface SuspiciousProcess {
  pid: number;
  name: string;
  exePath: string;
  riskLevel: "high" | "medium";
  reasons: string[];
  signatureStatus: string;
  hasExternalConnection: boolean;
}

export interface ScheduledTaskItem {
  name: string;
  taskPath: string;
  state: string;
  execute: string;
  arguments: string;
  author: string;
}

export interface PrivacyAccessEntry {
  device: "Camera" | "Microphone";
  appName: string;
  appPath: string;
  isActiveNow: boolean;
  lastUsedAt: string;
}

export interface NetworkDiagnostics {
  wifiConnected: boolean;
  ssid: string;
  signalPercent: number | null;
  radioType: string;
  rxMbps: string;
  txMbps: string;
  gateway: string;
  dnsServers: string[];
  pingCloudflareMs: number | null;
  pingGoogleMs: number | null;
}

export interface SystemEventItem {
  time: string;
  logName: string;
  level: string;
  provider: string;
  eventId: number;
  message: string;
}

export interface VirusTotalSummary {
  found: boolean;
  malicious: number;
  suspicious: number;
  harmless: number;
  undetected: number;
  message: string;
}

export interface FileSecurityReport {
  path: string;
  fileName: string;
  sizeBytes: number;
  md5: string;
  sha1: string;
  sha256: string;
  blake3: string;
  signatureStatus: string;
  signer: string;
  virustotalUrl: string;
  iocMatches: string[];
  vtResult: VirusTotalSummary | null;
}

export interface HardwareSpec {
  computerName: string;
  manufacturer: string;
  model: string;
  cpu: string;
  gpu: string[];
  motherboard: string;
  bios: string;
  ramSummary: string;
  osName: string;
  osBuild: string;
  ipv4Addresses: string[];
  cpuCores?: number | null;
  cpuThreads?: number | null;
  cpuBaseMhz?: number | null;
  cpuL2Kb?: number | null;
  cpuL3Kb?: number | null;
  cpuSocket?: string;
  virtualizationEnabled?: boolean | null;
  biosReleaseDate?: string;
  serialNumber?: string;
  bootMode?: string;
  secureBoot?: boolean | null;
  tpmPresent?: boolean | null;
  osDisplayVersion?: string;
  osInstallDate?: string;
  ramMaxCapacityGb?: number | null;
  ramSlotsTotal?: number | null;
  ramSlotsUsed?: number;
  macAddresses?: string[];
  audioDevices?: string[];
}

export interface DiskHealthInfo {
  deviceId?: string;
  friendlyName: string;
  model?: string | null;
  mediaType: string;
  busType: string;
  interfaceType?: string | null;
  healthStatus: string;
  operationalStatus?: string | null;
  serialNumber?: string | null;
  firmwareRevision?: string | null;
  driveLetters?: string[];
  isUsb?: boolean;
  smartLimited?: boolean;
  sizeGb: number;
  temperatureC: number | null;
  wearPercent: number | null;
  powerOnHours: number | null;
  readErrors: number | null;
  writeErrors: number | null;
  totalBytesWritten?: number | null;
  totalBytesRead?: number | null;
  availableSparePercent?: number | null;
  unsafeShutdowns?: number | null;
  mediaErrors?: number | null;
  trimEnabled?: boolean | null;
  // USB ADS (Alternate Data Streams) scan results — quick, time-budgeted,
  // surface-level only. Marked PARTIAL if scan could not complete within budget.
  ads_threats?: string[];
  ads_scan_status?: string | null;
}

export interface PowerPlanInfo {
  guid: string;
  name: string;
  isActive: boolean;
  kind?: string;
}

export interface OemThermalOption {
  id: number;
  label: string;
  subtitle: string;
  accent: string;
}

export interface OemThermalState {
  vendor: string;
  modelHint: string;
  activeModeId: number;
  requiresAdmin: boolean;
  modes: OemThermalOption[];
}

export interface BatteryWearPoint {
  date: string;
  healthPercent: number;
  fullChargeMwh: number;
}

export interface DeviceDriverIssue {
  name: string;
  deviceClass: string;
  manufacturer: string;
  errorCode: number;
  errorSummary: string;
}

export interface DeviceDriverHealthReport {
  totalDevices: number;
  errorCount: number;
  issues: DeviceDriverIssue[];
}

export interface BatteryHealthReport {
  hasBattery: boolean;
  name: string;
  status: string;
  chargePercent: number;
  designCapacityMwh: number | null;
  fullChargeCapacityMwh: number | null;
  healthPercent: number | null;
  cycleCount: number | null;
  powerPlan: string;
  dischargeRateMw?: number | null;
  chargeRateMw?: number | null;
  voltageMv?: number | null;
  remainingCapacityMwh?: number | null;
  powerWatts?: number | null;
  drainLevel?: "eco" | "normal" | "heavy" | "charging" | "ac" | string;
  wearHistory?: BatteryWearPoint[];
}

export interface ActionResponse {
  ok: boolean;
  message: string;
  output: string | null;
}

export interface FirewallRuleItem {
  displayName: string;
  program: string;
  direction: string;
  enabled: boolean;
}

export interface LanDevice {
  ip: string;
  mac: string;
  entryType: string;
  interfaceIp: string;
}

export interface PrivacyTweakItem {
  id: string;
  title: string;
  description: string;
  isHardened: boolean;
  statusLabel: string;
  category?: "telemetry" | "ads" | "security" | string;
}

export interface UpdateCheckResult {
  currentVersion: string;
  latestVersion: string;
  hasUpdate: boolean;
  releaseUrl: string;
  message: string;
}

export interface GithubCommunityStats {
  totalDownloads: number;
  latestReleaseDownloads: number;
  latestTag: string;
  releasesCount: number;
  stars: number;
}

export interface RamSlotInfo {
  deviceLocator: string;
  capacityBytes: number;
  speedMhz: number | null;
  memoryType: string;
  formFactor: string;
  manufacturer: string;
  partNumber: string;
  voltageMv: number | null;
}

export interface RamHealthReport {
  totalPhysicalBytes: number;
  usedPhysicalBytes: number;
  availablePhysicalBytes: number;
  standbyCacheBytes: number;
  freeBytes: number;
  usedPercent: number;
  commitTotalBytes: number;
  commitLimitBytes: number;
  commitPercent: number;
  kernelPagedBytes: number;
  kernelNonpagedBytes: number;
  totalSlots: number | null;
  usedSlots: number;
  channelMode: string;
  speedMhz: number | null;
  memoryType: string;
  pressureLevel: "normal" | "moderate" | "high" | string;
  wheaErrorCount: number;
  slots: RamSlotInfo[];
}

export interface GpuDriverInfo {
  name: string;
  driverVersion: string;
  driverDate: string | null;
  driverAgeDays: number | null;
  isOutdated: boolean;
  vramMb: number | null;
}

export interface DisplayModeInfo {
  adapterName: string;
  width: number;
  height: number;
  currentRefreshHz: number;
  maxRefreshHz: number;
  canIncreaseHz: boolean;
}

export interface ThermalGpuHealthReport {
  cpuName: string;
  cpuBaseMhz: number | null;
  cpuCurrentMhz: number | null;
  gpus: GpuDriverInfo[];
  displays: DisplayModeInfo[];
}

export interface CrashingAppSummary {
  appName: string;
  crashCount: number;
  hangCount: number;
  totalCount: number;
  lastSeen: string;
}

export interface StabilityEventItem {
  time: string;
  kind: "bsod" | "shutdown" | "crash" | "hang" | string;
  source: string;
  eventId: number;
  appName: string;
  message: string;
}

export interface StabilityHealthReport {
  score: number;
  bsodCount: number;
  unexpectedShutdownCount: number;
  appCrashCount: number;
  appHangCount: number;
  periodDays: number;
  topApps: CrashingAppSummary[];
  recentEvents: StabilityEventItem[];
}

export interface RamTrimResult {
  freedBytes: number;
  trimmedProcesses: number;
  beforePercent: number;
  afterPercent: number;
}

export interface AppBandwidthEntry {
  name: string;
  exePath: string;
  pids: number[];
  activeConnections: number;
  bytesPerSec: number;
  totalBytes: number;
  remoteHosts: string[];
}

export interface HistoryPoint {
  timestamp: number;
  cpuPercent: number;
  ramPercent: number;
  gpuPercent: number;
  netBytesPerSec: number;
  diskBytesPerSec: number;
}

export interface ActiveShieldConfig {
  lolbinsGuard: boolean;
  outboundC2Guard: boolean;
  hostsPersistenceGuard: boolean;
  arpMitmGuard: boolean;
  privacyGuard?: boolean;
  whitelist: string[];
}

export interface ActiveShieldAlert {
  fingerprint: string;
  sensor: "lolbins" | "outbound_c2" | "hosts" | "arp_mitm" | string;
  severity: "high" | "warning" | "info";
  title: string;
  detail: string;
  pid?: number | null;
  processName?: string | null;
  exePath?: string | null;
  remoteAddr?: string | null;
}

export interface ActiveShieldScanResult {
  alerts: ActiveShieldAlert[];
  gatewayIp: string | null;
  gatewayMac: string | null;
  hostsHash: string;
  scannedProcesses: number;
  scannedConnections: number;
  scanDurationMs: number;
}

export interface ActiveShieldMeta {
  gatewayIp: string | null;
  gatewayMac: string | null;
  hostsHash: string;
  scannedProcesses: number;
  scannedConnections: number;
  scanDurationMs: number;
  lastScanTime: string | null;
}

export interface AlertHistoryItem {
  id: number;
  time: string;
  severity: "high" | "warning" | "info";
  source: "shield" | "system";
  title: string;
  detail: string;
  read: boolean;
}

export interface WatchdogEvent {
  id: number;
  time: string;
  severity: "high" | "warning" | "info";
  title: string;
  detail: string;
  sensor?: "lolbins" | "outbound_c2" | "hosts" | "arp_mitm" | "privacy" | "startup" | "system";
  pid?: number;
  processName?: string;
  exePath?: string;
  remoteAddr?: string;
  fingerprint?: string;
}

export type NavTab =
  | "dashboard"
  | "processes"
  | "health"
  | "storage"
  | "security"
  | "scan"
  | "workbench"
  | "tools"
  | "help"
  | "settings";

export type StartupPageTab =
  | "dashboard"
  | "processes"
  | "health"
  | "storage"
  | "security"
  | "scan"
  | "workbench"
  | "tools";

export type AccentTheme = "cyan" | "emerald" | "amber" | "violet";

export type DefenderScanType = "quick" | "full" | "custom";

export type DefenderScanOutcome = "idle" | "running" | "clean" | "threats_found" | "failed";

export interface DefenderScanState {
  running: boolean;
  scanType: DefenderScanType;
  target: string | null;
  startedAt: string | null;
  finishedAt: string | null;
  exitCode: number | null;
  outcome: DefenderScanOutcome;
  message: string;
  output: string[];
}

export interface DefenderScanHistoryEntry {
  id: string;
  scanType: DefenderScanType;
  target: string | null;
  startedAt: string;
  finishedAt: string | null;
  exitCode: number | null;
  outcome: DefenderScanOutcome;
  message: string;
}

export interface DefenderThreat {
  threatId: string;
  threat: string;
  initialDetectionTime: string | null;
  actionSuccess: boolean;
  resources: string[];
}

export interface DefenderStatus {
  available: boolean;
  amServiceEnabled: boolean;
  antivirusEnabled: boolean;
  realTimeProtectionEnabled: boolean;
  tamperProtected: boolean;
  engineVersion: string;
  signatureVersion: string;
  signatureAgeDays: number | null;
  lastQuickScan: string | null;
  lastFullScan: string | null;
  quickScanAgeDays: number | null;
  fullScanAgeDays: number | null;
  threatCount: number;
  threats: DefenderThreat[];
  message: string;
}

export type AppLanguage = "id" | "en";

export type TempUnit = "C" | "F";

export type TrayIconMode = "temp" | "cpu" | "logo";

export type WidgetStyle = "pill" | "classic" | "gamer" | "power";

export interface WidgetMetricsConfig {
  cpu: boolean;
  ram: boolean;
  gpu: boolean;
  temp: boolean;
  net: boolean;
  disk: boolean;
  bat: boolean;
}

export interface WidgetRuntimeConfig {
  style: WidgetStyle;
  opacity: number;
  alwaysOnTop: boolean;
  clickThrough: boolean;
  tempUnit: TempUnit;
  theme: AccentTheme;
  lightMode: boolean;
  language: AppLanguage;
  metrics: WidgetMetricsConfig;
}

export interface AppSettings {
  theme: AccentTheme;
  lightMode: boolean;
  language: AppLanguage;
  pollIntervalMs: number;
  alertsEnabled: boolean;
  watchdogEnabled: boolean;
  ramAlertThreshold: number;
  diskLowGbThreshold: number;
  cpuAlertThreshold: number;
  compactMode: boolean;
  autoCleanEnabled: boolean;
  autoCleanIntervalDays: number;
  autoCleanLowDiskGb: number;
  lastAutoCleanAt: number | null;
  lastAutoCleanFreed: number;
  trayTempIcon: boolean;
  defaultStartupPage: StartupPageTab;
  tempUnit: TempUnit;
  defaultPrivacyMask: boolean;
  closeToTray: boolean;
  trayIconMode: TrayIconMode;
  autoEcoOnLowBattery: boolean;
  tempAlertThreshold: number;
  batteryLowAlertThreshold: number;
  widgetStyle: WidgetStyle;
  widgetOpacity: number;
  widgetAlwaysOnTop: boolean;
  widgetClickThrough: boolean;
  widgetAutoShow: boolean;
  widgetMetrics: WidgetMetricsConfig;
}

export interface ToastMessage {
  id: number;
  type: "success" | "error" | "info";
  text: string;
}

export interface DiagnosticFinding {
  id: string;
  severity: "critical" | "warning" | "ok";
  category: "cpu" | "thermal" | "ram" | "disk" | "startup";
  title: string;
  explanation: string;
  actionId: string | null;
  actionLabel: string | null;
  actionTarget: string | null;
}

export interface DiagnosticReport {
  healthScore: number;
  verdict: string;
  summary: string;
  cpuUsage: number;
  ramPercent: number;
  maxTempC: number | null;
  diskIoMbps: number;
  generatedAt: string;
  findings: DiagnosticFinding[];
}

export interface AutoBoosterRule {
  id: string;
  label: string;
  exeName: string;
  category: "game" | "work" | "custom";
  enabled: boolean;
}

export interface AutoBoosterConfig {
  enabled: boolean;
  autoHighPerformance: boolean;
  autoTrimRam: boolean;
  autoShowHud: boolean;
  muteAlerts: boolean;
  rules: AutoBoosterRule[];
}

export interface FileLockerProcess {
  pid: number;
  name: string;
  appName: string;
  serviceName: string;
  appType: string;
  exePath: string;
  isCritical: boolean;
  restartable: boolean;
}

export interface FileLockReport {
  targetPath: string;
  isDir: boolean;
  scannedFiles: number;
  truncated: boolean;
  elapsedMs: number;
  lockers: FileLockerProcess[];
}

export interface WingetOutdatedApp {
  name: string;
  id: string;
  installedVersion: string;
  availableVersion: string;
  source: string;
}

export interface WingetUpgradeList {
  wingetAvailable: boolean;
  wingetVersion: string;
  elapsedMs: number;
  message: string;
  apps: WingetOutdatedApp[];
}

export interface HostsEntry {
  lineNumber: number;
  ip: string;
  domains: string[];
  classification: "local" | "adblock" | "suspicious" | string;
  reason: string;
}

export interface HostsReport {
  hostsPath: string;
  totalEntries: number;
  localCount: number;
  adblockCount: number;
  suspiciousCount: number;
  isAdmin: boolean;
  entries: HostsEntry[];
}

export interface DnsPresetBenchmark {
  id: string;
  name: string;
  tagline: string;
  primary: string;
  secondary: string;
  latencyMs: number | null;
  isFastest: boolean;
}

export interface NetworkAdapterDns {
  alias: string;
  description: string;
  currentDns: string[];
  activePresetId: string;
}

export interface DnsStatusReport {
  isAdmin: boolean;
  elapsedMs: number;
  adapters: NetworkAdapterDns[];
  presets: DnsPresetBenchmark[];
}

export interface WakeLockEntry {
  category: string;
  callerType: string;
  name: string;
  path: string;
  reason: string;
}

export interface WakeLockReport {
  isAdmin: boolean;
  requiresAdmin: boolean;
  activeCount: number;
  elapsedMs: number;
  message: string;
  entries: WakeLockEntry[];
}

// ---------------------------------------------------------------------------
// Fase 2 — Workbench: Evidence Pack (F1), Baseline & Drift (F2), Audit Trail (F3)
// ---------------------------------------------------------------------------

export interface AuditEntry {
  ts: string;
  action: string;
  target: string;
  paramsSummary: string;
  result: string;
  elevated: boolean;
  appVersion: string;
}

export interface AuditLogReport {
  selectedMonth: string;
  availableMonths: string[];
  entries: AuditEntry[];
  totalMatched: number;
  returned: number;
  truncated: boolean;
  malformedLines: number;
  actions: string[];
  filePath: string;
}

export interface BaselineCounts {
  startup: number;
  scheduledTasks: number;
  hostsEntries: number;
  listeningPorts: number;
  firewallRules: number;
  installedApps: number;
  privacyTweaks: number;
  securityChecks: number;
}

export interface BaselineSummary {
  id: string;
  label: string;
  createdAt: string;
  hostname: string;
  appVersion: string;
  sizeBytes: number;
  counts: BaselineCounts;
  failedCategories: string[];
  warnings: string[];
}

export interface DiffItem {
  key: string;
  summary: string;
}

export interface ChangedItem {
  key: string;
  summary: string;
  before: string;
  after: string;
}

export interface CategoryDiff {
  key: string;
  added: DiffItem[];
  removed: DiffItem[];
  changed: ChangedItem[];
  skipped: boolean;
  note: string;
}

export interface BaselineDiffReport {
  baselineId: string;
  baselineLabel: string;
  baselineCreatedAt: string;
  baselineHostname: string;
  targetId: string;
  targetLabel: string;
  targetCreatedAt: string;
  targetHostname: string;
  comparedToCurrent: boolean;
  generatedAt: string;
  hasDrift: boolean;
  totalAdded: number;
  totalRemoved: number;
  totalChanged: number;
  skippedCategories: number;
  warnings: string[];
  categories: CategoryDiff[];
}

export interface RedactionOptions {
  hostname: boolean;
  username: boolean;
  serial: boolean;
  ipMac: boolean;
}

export interface EvidenceOptions {
  caseRef: string;
  examiner: string;
  organization: string;
  notes: string;
  redact: RedactionOptions;
}

export interface EvidencePackResult {
  packId: string;
  directory: string;
  reportPath: string;
  dataPath: string;
  manifestPath: string;
  checksumPath: string;
  manifestSha256: string;
  totalBytes: number;
  redactedFields: string[];
  warnings: string[];
}

export interface EvidencePackSummary {
  packId: string;
  generatedAt: string;
  caseRef: string;
  examiner: string;
  organization: string;
  directory: string;
  manifestSha256: string;
  sizeBytes: number;
  redactedFields: string[];
}

// ---------------------------------------------------------------------------
// Fase 3 - F4 Hardening Checklist, F5 Custom Alert Rules, F6 IOC Watchlist, F7 Template & CSV
// ---------------------------------------------------------------------------

export type WorkbenchTab =
  | "evidence"
  | "baseline"
  | "audit"
  | "hardening"
  | "alerts"
  | "ioc"
  | "folder"
  | "usb"
  | "reports";

export interface HardeningCounts {
  ok: number;
  recommend: number;
  fail: number;
  unknown: number;
}

export interface HardeningItem {
  id: string;
  category: string;
  title: string;
  description: string;
  status: "ok" | "recommend" | "fail" | "unknown";
  current: string;
  recommendation: string;
  fixable: boolean;
  revertible: boolean;
  reference: string;
}

export interface HardeningReport {
  schema: number;
  generatedAt: string;
  score: number;
  isAdmin: boolean;
  counts: HardeningCounts;
  policyReference: string;
  items: HardeningItem[];
  warnings: string[];
}

export interface HardeningFixResult {
  itemId: string;
  changed: boolean;
  message: string;
  revertible: boolean;
}

export interface AlertActions {
  toast: boolean;
  audit: boolean;
  notify: boolean;
  sound: boolean;
}

export type AlertRuleKind =
  | "cpu"
  | "ram"
  | "temp"
  | "diskFreeGb"
  | "battery"
  | "processFromTemp"
  | "newListeningPort"
  | "hostsChanged"
  | "startupChanged"
  | "baselineDrift";

export interface AlertRule {
  id: string;
  name: string;
  enabled: boolean;
  kind: AlertRuleKind;
  threshold: number | null;
  durationSecs: number;
  cooldownSecs: number;
  actions: AlertActions;
}

export interface AlertRulesConfig {
  schema: number;
  enabled: boolean;
  rules: AlertRule[];
}

export interface AlertEvent {
  ruleId: string;
  ruleName: string;
  kind: string;
  severity: string;
  message: string;
  ts: string;
  toast: boolean;
  sound: boolean;
}

export interface IocEntry {
  id: string;
  sha256: string;
  filename: string;
  port: number | null;
  remoteIp: string;
  note: string;
  source: string;
  addedAt: string;
}

export interface IocWatchlist {
  schema: number;
  updatedAt: string;
  entries: IocEntry[];
}

export interface IocImportResult {
  added: number;
  updated: number;
  skipped: number;
  total: number;
  warnings: string[];
}

export interface IocMatch {
  kind: string;
  value: string;
  note: string;
  target: string;
}

export interface IocScanReport {
  scannedAt: string;
  processesScanned: number;
  connectionsScanned: number;
  entries: number;
  matches: IocMatch[];
  warnings: string[];
}

export interface ReportTemplate {
  organization: string;
  unit: string;
  examiner: string;
  reference: string;
  footerNote: string;
}

export interface AlertHistoryEntry {
  ts: string;
  ruleId: string;
  ruleName: string;
  kind: string;
  severity: string;
  message: string;
}

export interface FolderFileEntry {
  relPath: string;
  size: number;
  modified: number;
  sha256: string;
}

export interface FolderSnapshotSummary {
  id: string;
  path: string;
  label: string;
  scannedAt: string;
  fileCount: number;
  totalBytes: number;
  hashed: number;
  skippedLarge: number;
  skippedUnreadable: number;
  truncated: boolean;
}

export interface FolderSnapshot extends FolderSnapshotSummary {
  durationMs: number;
  files: FolderFileEntry[];
}

export interface FolderChange {
  relPath: string;
  beforeSha256: string;
  afterSha256: string;
  sizeBefore: number;
  sizeAfter: number;
}

export interface FolderDiffReport {
  snapshotId: string;
  path: string;
  label: string;
  comparedAt: string;
  filesScanned: number;
  added: FolderChange[];
  modified: FolderChange[];
  removed: FolderChange[];
  unchanged: number;
  warnings: string[];
}

export interface BackupExportResult {
  path: string;
  fileCount: number;
  totalBytes: number;
  createdAt: string;
}

export interface BackupRestoreResult {
  restored: number;
  skipped: number;
  warnings: string[];
  safetyBackupPath: string | null;
}

export interface UsbDevice {
  id: string;
  name: string;
  vendor: string;
  product: string;
  serial: string;
  class: string;
}

export interface UsbHistoryReport {
  schema: number;
  scannedAt: string;
  devices: UsbDevice[];
  exportedPath: string;
  warnings: string[];
}

export interface IncidentReportResult {
  reportId: string;
  directory: string;
  htmlPath: string;
  jsonPath: string;
  manifestPath: string;
  checksumPath: string;
  manifestSha256: string;
  totalBytes: number;
  evidencePackId: string;
  evidenceDirectory: string;
  hardeningScore: number | null;
  securityScore: number | null;
  baselineId: string | null;
  baselineHasDrift: boolean;
  baselineTotalChanges: number;
  auditCount: number;
  redactedFields: string[];
  warnings: string[];
}
