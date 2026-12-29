import React, { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Maximize2,
  Minimize2,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Stethoscope,
  Zap,
} from "lucide-react";
import { api } from "../api";
import { HistoryChart24h } from "../components/HistoryChart24h";
import { Sparkline } from "../components/Sparkline";
import type {
  AccentTheme,
  AppLanguage,
  BatteryHealthReport,
  DiskHealthInfo,
  NavTab,
  NetworkDiagnostics,
  PowerPlanInfo,
  PrivacyAccessEntry,
  SecurityAuditReport,
  SystemSnapshot,
  TempUnit,
} from "../types";
import { formatBytes, formatSpeed, formatTemp, formatUptime } from "../utils/format";
import { ACCENT_HEX_MAP, t } from "../utils/i18n";

interface DashboardPageProps {
  snapshot: SystemSnapshot | null;
  accentTheme: AccentTheme;
  language: AppLanguage;
  tempUnit?: TempUnit;
  focusMode: boolean;
  cpuHistory: number[];
  ramHistory: number[];
  gpuHistory: number[];
  netDownHistory: number[];
  netUpHistory: number[];
  onNavigate: (tab: NavTab, subTab?: string) => void;
  onToggleFocusMode: () => void;
  onTrimRam: () => void;
  onOpenDiagnose: () => void;
  compactMode: boolean;
  onToggleCompactMode: () => void;
  onToast: (type: "success" | "error" | "info", text: string) => void;
}

interface SecondaryCacheData {
  ts: number;
  powerPlans: PowerPlanInfo[];
  diskHealth: DiskHealthInfo[];
  securityAudit: SecurityAuditReport | null;
  privacyLogs: PrivacyAccessEntry[];
  netDiag: NetworkDiagnostics | null;
  batteryHealth: BatteryHealthReport | null;
  cleanableBytes: number | null;
  startupCount: number | null;
}

let dashboardSecondaryCache: SecondaryCacheData | null = null;
let dashboardSecondaryCacheLang: AppLanguage | null = null;
const SECONDARY_CACHE_TTL_MS = 120_000;

export const DashboardPage: React.FC<DashboardPageProps> = ({
  snapshot,
  accentTheme,
  language,
  tempUnit = "C",
  cpuHistory,
  ramHistory,
  gpuHistory,
  netDownHistory,
  netUpHistory,
  onNavigate,
  onTrimRam,
  onOpenDiagnose,
  compactMode,
  onToggleCompactMode,
  onToast,
}) => {
  const en = language === "en";
  const [topMetric, setTopMetric] = useState<"ram" | "cpu">("ram");
  const [powerPlans, setPowerPlans] = useState<PowerPlanInfo[]>(
    () => dashboardSecondaryCache?.powerPlans ?? []
  );
  const [diskHealth, setDiskHealth] = useState<DiskHealthInfo[]>(
    () => dashboardSecondaryCache?.diskHealth ?? []
  );
  const [securityAudit, setSecurityAudit] = useState<SecurityAuditReport | null>(
    () => dashboardSecondaryCache?.securityAudit ?? null
  );
  const [privacyLogs, setPrivacyLogs] = useState<PrivacyAccessEntry[]>(
    () => dashboardSecondaryCache?.privacyLogs ?? []
  );
  const [netDiag, setNetDiag] = useState<NetworkDiagnostics | null>(
    () => dashboardSecondaryCache?.netDiag ?? null
  );
  const [batteryHealth, setBatteryHealth] = useState<BatteryHealthReport | null>(
    () => dashboardSecondaryCache?.batteryHealth ?? null
  );
  const [cleanableBytes, setCleanableBytes] = useState<number | null>(
    () => dashboardSecondaryCache?.cleanableBytes ?? null
  );
  const [startupCount, setStartupCount] = useState<number | null>(
    () => dashboardSecondaryCache?.startupCount ?? null
  );
  const [loadingSecondary, setLoadingSecondary] = useState(false);

  const accentHex = ACCENT_HEX_MAP[accentTheme];

  const loadSecondaryTelemetry = async (force = false) => {
    if (
      !force &&
      dashboardSecondaryCache &&
      dashboardSecondaryCacheLang === language &&
      Date.now() - dashboardSecondaryCache.ts < SECONDARY_CACHE_TTL_MS
    ) {
      return;
    }
    setLoadingSecondary(true);
    try {
      const [pp, dh, sec, priv, net, bat, quickJunk, startups] = await Promise.all([
        api.getPowerPlans().catch(() => []),
        api.getDiskHealth().catch(() => []),
        api.runSecurityAudit().catch(() => null),
        api.getPrivacyAccess().catch(() => []),
        api.getNetworkDiagnostics().catch(() => null),
        api.getBatteryHealth().catch(() => null),
        api.scanQuickCleanerBytes().catch(() => null),
        api.getStartupItems().catch(() => []),
      ]);
      setPowerPlans(pp);
      setDiskHealth(dh);
      setSecurityAudit(sec);
      setPrivacyLogs(priv);
      setNetDiag(net);
      setBatteryHealth(bat);
      setStartupCount(startups.length);
      setCleanableBytes(quickJunk);
      dashboardSecondaryCache = {
        ts: Date.now(),
        powerPlans: pp,
        diskHealth: dh,
        securityAudit: sec,
        privacyLogs: priv,
        netDiag: net,
        batteryHealth: bat,
        cleanableBytes: quickJunk,
        startupCount: startups.length,
      };
      dashboardSecondaryCacheLang = language;
    } finally {
      setLoadingSecondary(false);
    }
  };

  useEffect(() => {
    loadSecondaryTelemetry(false);
  }, []);

  const prevLangRef = React.useRef<AppLanguage>(language);
  useEffect(() => {
    if (prevLangRef.current === language) return;
    prevLangRef.current = language;
    dashboardSecondaryCache = null;
    dashboardSecondaryCacheLang = null;
    api
      .setAppLanguage(language)
      .then(() => loadSecondaryTelemetry(true))
      .catch(() => {});
  }, [language]);

  const handlePowerSwitch = async (p: PowerPlanInfo) => {
    try {
      const msg = await api.setPowerPlan(p.guid);
      onToast("success", `${msg} (${p.name})`);
      const freshPlans = await api.getPowerPlans();
      setPowerPlans(freshPlans);
      if (dashboardSecondaryCache) {
        dashboardSecondaryCache = { ...dashboardSecondaryCache, powerPlans: freshPlans };
      }
    } catch (e) {
      onToast("error", String(e));
    }
  };

  const [optimizing, setOptimizing] = useState(false);
  const [optimizeSummary, setOptimizeSummary] = useState<string | null>(null);

  const handleOptimizeNow = async () => {
    if (optimizing) return;
    setOptimizing(true);
    try {
      const [ramRes, cleanRes, dnsRes] = await Promise.all([
        api.trimRam().catch(() => null),
        api.runCleaner(["user_temp", "windows_temp"]).catch(() => null),
        api.runQuickAction("flush_dns").catch(() => null),
      ]);
      const freshBytes = await api.scanQuickCleanerBytes().catch(() => null);
      if (freshBytes != null) {
        setCleanableBytes(freshBytes);
        if (dashboardSecondaryCache) {
          dashboardSecondaryCache = { ...dashboardSecondaryCache, cleanableBytes: freshBytes };
        }
      }
      const parts: string[] = [];
      if (ramRes) {
        parts.push(
          en
            ? `RAM freed ${formatBytes(ramRes.freedBytes)}`
            : `RAM dilepas ${formatBytes(ramRes.freedBytes)}`
        );
      }
      if (cleanRes) {
        parts.push(
          en
            ? `Temp cleaned ${formatBytes(cleanRes.freedBytes)}`
            : `Temp bersih ${formatBytes(cleanRes.freedBytes)}`
        );
      }
      if (dnsRes?.ok) {
        parts.push(en ? "DNS flushed" : "DNS segar");
      }
      const msg =
        parts.length > 0
          ? `${en ? "Optimization complete:" : "Optimasi selesai:"} ${parts.join(" · ")}`
          : en
          ? "System already optimized."
          : "Sistem sudah optimal.";
      setOptimizeSummary(msg);
      onToast("success", msg);
    } catch (e) {
      onToast("error", String(e));
    } finally {
      setOptimizing(false);
    }
  };

  const handleQuickCleanTemp = async () => {
    try {
      const res = await api.runCleaner(["user_temp", "browser_cache"]);
      onToast(
        "success",
        en
          ? `Quick Clean finished: ${formatBytes(res.freedBytes)} freed (${res.deletedFiles} files).`
          : `Pembersihan selesai: ${formatBytes(res.freedBytes)} dibebaskan (${res.deletedFiles} file).`
      );
      const freshBytes = await api.scanQuickCleanerBytes().catch(() => null);
      if (freshBytes != null) {
        setCleanableBytes(freshBytes);
        if (dashboardSecondaryCache) {
          dashboardSecondaryCache = { ...dashboardSecondaryCache, cleanableBytes: freshBytes };
        }
      }
    } catch (e) {
      onToast("error", String(e));
    }
  };

  const sortedTopApps = useMemo(() => {
    const list = [...(snapshot?.topProcesses || [])];
    if (topMetric === "cpu") {
      list.sort((a, b) => b.cpuUsage - a.cpuUsage);
    } else {
      list.sort((a, b) => b.memoryBytes - a.memoryBytes);
    }
    return list.slice(0, 6);
  }, [snapshot?.topProcesses, topMetric]);

  if (!snapshot) {
    return (
      <div className="h-full flex items-center justify-center text-slate-400 text-sm">
        {en ? "Loading system telemetry..." : "Memuat telemetri sistem..."}
      </div>
    );
  }

  const activePrivacy = privacyLogs.filter((p) => p.isActiveNow);
  const maxTopMem = Math.max(...sortedTopApps.map((p) => p.memoryBytes), 1);
  const cDrive = snapshot.disks.find((d) => d.mountPoint.toUpperCase().startsWith("C:"));

  const topRamApp = [...(snapshot.topProcesses || [])].sort(
    (a, b) => b.memoryBytes - a.memoryBytes
  )[0];

  const insights: { tone: "ok" | "warn"; text: string }[] = [];
  if (snapshot.memoryPercent >= 85 && topRamApp) {
    insights.push({
      tone: "warn",
      text: en
        ? `High memory (${snapshot.memoryPercent.toFixed(0)}%) — ${topRamApp.name} using ${formatBytes(topRamApp.memoryBytes)}`
        : `RAM tinggi (${snapshot.memoryPercent.toFixed(0)}%) — ${topRamApp.name} memakai ${formatBytes(topRamApp.memoryBytes)}`,
    });
  }
  if (cDrive && cDrive.usedPercent >= 85) {
    insights.push({
      tone: "warn",
      text: en
        ? `Drive C: ${cDrive.usedPercent.toFixed(0)}% full (${formatBytes(cDrive.availableSpace)} free)`
        : `Drive C: terisi ${cDrive.usedPercent.toFixed(0)}% (kosong ${formatBytes(cDrive.availableSpace)})`,
    });
  }
  if (activePrivacy.length > 0) {
    insights.push({
      tone: "warn",
      text: en
        ? `${activePrivacy[0].device} is currently in use by ${activePrivacy[0].appName}`
        : `${activePrivacy[0].device} sedang dipakai oleh ${activePrivacy[0].appName}`,
    });
  }
  const primaryInsight =
    insights[0] || {
      tone: "ok" as const,
      text: en
        ? `System sensors look healthy across ${snapshot.processCount} active processes.`
        : `Semua sensor sistem dalam kondisi normal (${snapshot.processCount} proses aktif).`,
    };

  return (
    <div className="space-y-6 pb-8">
      {/* Page Header: clean title + unboxed inline metadata + 2 calm controls */}
      <header className="flex flex-wrap items-end justify-between gap-4 pb-5 border-b border-slate-800">
        <div className="space-y-1 min-w-0">
          <h1 className="text-xl font-semibold text-slate-50 tracking-tight">
            {t(language, "overviewTitle")}
          </h1>
          <p className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-400">
            <span>{snapshot.osVersion}</span>
            <span aria-hidden="true" className="text-slate-600">·</span>
            <span className="font-mono">{snapshot.hostname}</span>
            <span aria-hidden="true" className="text-slate-600">·</span>
            <span className="tabular-nums">
              {en ? "Up" : "Uptime"} {formatUptime(snapshot.uptimeSecs, language)}
            </span>
            {snapshot.battery && (
              <>
                <span aria-hidden="true" className="text-slate-600">·</span>
                <button
                  type="button"
                  onClick={() => onNavigate("health", "battery")}
                  className="tabular-nums hover:text-slate-200 transition-colors cursor-pointer"
                >
                  {en ? "Battery" : "Baterai"} {snapshot.battery.percent}%
                </button>
              </>
            )}
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onToggleCompactMode}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-800 bg-slate-900 hover:bg-slate-800/80 text-xs font-medium text-slate-300 transition-colors cursor-pointer whitespace-nowrap"
          >
            {compactMode ? (
              <Maximize2 className="w-3.5 h-3.5" />
            ) : (
              <Minimize2 className="w-3.5 h-3.5" />
            )}
            {compactMode ? (en ? "Full view" : "Lengkap") : en ? "Compact" : "Ringkas"}
          </button>
          <button
            type="button"
            onClick={() => loadSecondaryTelemetry(true)}
            disabled={loadingSecondary}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-800 bg-slate-900 hover:bg-slate-800/80 disabled:opacity-50 text-xs font-medium text-slate-300 transition-colors cursor-pointer whitespace-nowrap"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loadingSecondary ? "animate-spin" : ""}`} />
            {en ? "Refresh" : "Segarkan"}
          </button>
        </div>
      </header>

      {optimizeSummary && (
        <div className="flex items-center justify-between gap-3 px-4 py-2.5 rounded-lg bg-emerald-500/10 border border-emerald-500/25 text-xs text-emerald-300">
          <span className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            {optimizeSummary}
          </span>
          <button
            type="button"
            onClick={() => setOptimizeSummary(null)}
            aria-label="Close"
            className="text-emerald-400/70 hover:text-emerald-200 cursor-pointer font-semibold px-1"
          >
            &times;
          </button>
        </div>
      )}

      {/* Calm Status & Action Bar (no boxed card clutter) */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-2 text-xs text-slate-300 min-w-0">
          {primaryInsight.tone === "ok" ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          ) : (
            <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
          )}
          <span className="truncate">{primaryInsight.text}</span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleOptimizeNow}
            disabled={optimizing}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold text-slate-950 transition-opacity hover:opacity-90 disabled:opacity-60 cursor-pointer whitespace-nowrap"
            style={{ backgroundColor: "var(--accent-hex)" }}
          >
            <Zap className="w-3.5 h-3.5" />
            {optimizing
              ? en
                ? "Optimizing..."
                : "Mengoptimalkan..."
              : en
              ? "Optimize"
              : "Optimalkan"}
          </button>
          <button
            type="button"
            onClick={onOpenDiagnose}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-800 bg-slate-900 hover:bg-slate-800/80 text-xs font-medium text-slate-200 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Stethoscope className="w-3.5 h-3.5 text-slate-400" />
            {en ? "Diagnose" : "Diagnosa"}
          </button>
          <button
            type="button"
            onClick={onTrimRam}
            className="px-3 py-1.5 rounded-lg border border-slate-800 bg-slate-900 hover:bg-slate-800/80 text-xs font-medium text-slate-200 transition-colors cursor-pointer whitespace-nowrap"
          >
            Trim RAM
          </button>
          {powerPlans.length > 0 && (
            <div className="hidden lg:inline-flex items-center rounded-lg bg-slate-900 border border-slate-800 p-0.5 ml-1">
              {powerPlans.map((p) => (
                <button
                  key={p.guid}
                  type="button"
                  onClick={() => handlePowerSwitch(p)}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-medium cursor-pointer transition-colors whitespace-nowrap ${
                    p.isActive
                      ? "bg-slate-800 text-slate-50"
                      : "text-slate-500 hover:text-slate-200"
                  }`}
                >
                  {p.name}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Row 1: 4 Primary Telemetry Panels (single elevation, clean tabular figures) */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="surface-card p-5 flex flex-col justify-between gap-4">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="text-xs font-medium text-slate-400">CPU</div>
              <div className="text-[28px] font-semibold tracking-tight leading-tight mt-1 tabular-nums text-slate-50">
                {snapshot.cpuUsage.toFixed(1)}%
              </div>
              <p className="text-xs text-slate-500 mt-1 truncate" title={snapshot.cpuBrand}>
                {snapshot.cpuBrand}
              </p>
            </div>
            <div className="text-right text-[11px] text-slate-400 font-mono tabular-nums shrink-0 pt-0.5">
              <div>{(snapshot.cpuFrequencyMhz / 1000).toFixed(2)} GHz</div>
              <div className="text-slate-500 mt-0.5">
                {snapshot.physicalCores}C / {snapshot.cpuCores.length}T
              </div>
            </div>
          </div>
          <Sparkline data={cpuHistory} max={100} color={accentHex} height={44} />
        </div>

        <div className="surface-card p-5 flex flex-col justify-between gap-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="text-xs font-medium text-slate-400">Memory</div>
              <div className="text-[28px] font-semibold tracking-tight leading-tight mt-1 tabular-nums text-slate-50">
                {snapshot.memoryPercent.toFixed(1)}%
              </div>
              <p className="text-xs text-slate-500 mt-1 tabular-nums">
                {formatBytes(snapshot.memoryUsed)} / {formatBytes(snapshot.memoryTotal)}
              </p>
            </div>
            <div className="text-right text-[11px] text-slate-400 font-mono tabular-nums shrink-0 pt-0.5">
              <div>Free {formatBytes(snapshot.memoryAvailable)}</div>
              <div className="text-slate-500 mt-0.5">Swap {formatBytes(snapshot.swapUsed)}</div>
            </div>
          </div>
          <Sparkline data={ramHistory} max={100} color="#10b981" height={44} />
        </div>

        <div className="surface-card p-5 flex flex-col justify-between gap-4">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="text-xs font-medium text-slate-400">Graphics</div>
              <div className="text-[28px] font-semibold tracking-tight leading-tight mt-1 tabular-nums text-slate-50">
                {snapshot.gpu?.utilizationPercent != null
                  ? `${snapshot.gpu.utilizationPercent.toFixed(0)}%`
                  : "Idle"}
              </div>
              <p
                className="text-xs text-slate-500 mt-1 truncate"
                title={snapshot.gpu?.name || ""}
              >
                {snapshot.gpu?.name || (en ? "Detecting GPU..." : "Mendeteksi GPU...")}
              </p>
            </div>
            <div className="text-right text-[11px] text-slate-400 font-mono tabular-nums shrink-0 pt-0.5">
              <div>
                {snapshot.gpu?.memoryUsedMb != null ? snapshot.gpu.memoryUsedMb : "-"}
                {snapshot.gpu?.memoryTotalMb ? ` / ${snapshot.gpu.memoryTotalMb} MB` : " MB"}
              </div>
              <div className="text-slate-500 mt-0.5">
                {snapshot.gpu?.temperatureC != null
                  ? formatTemp(snapshot.gpu.temperatureC, tempUnit)
                  : snapshot.gpu?.source || "-"}
              </div>
            </div>
          </div>
          <Sparkline data={gpuHistory} max={100} color="#f59e0b" height={44} />
        </div>

        <div className="surface-card p-5 flex flex-col justify-between gap-4">
          <div>
            <div className="flex items-center justify-between text-xs font-medium text-slate-400">
              <span>{en ? "Network & Disk" : "Jaringan & Disk"}</span>
              <span className="font-mono text-[11px] text-slate-500 tabular-nums">
                RX {formatBytes(snapshot.netTotalRx)}
              </span>
            </div>
            <div className="grid grid-cols-2 gap-3 mt-2.5 text-xs">
              <div>
                <div className="text-[11px] text-slate-500">Network</div>
                <div className="font-semibold text-slate-100 font-mono tabular-nums mt-0.5 truncate">
                  ↓ {formatSpeed(snapshot.netRxBytesPerSec)}
                </div>
                <div className="text-[11px] text-slate-400 font-mono tabular-nums truncate mt-0.5">
                  ↑ {formatSpeed(snapshot.netTxBytesPerSec)}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-slate-500">Disk I/O</div>
                <div className="font-semibold text-slate-100 font-mono tabular-nums mt-0.5 truncate">
                  R {formatSpeed(snapshot.diskReadBytesPerSec)}
                </div>
                <div className="text-[11px] text-slate-400 font-mono tabular-nums truncate mt-0.5">
                  W {formatSpeed(snapshot.diskWriteBytesPerSec)}
                </div>
              </div>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <Sparkline data={netDownHistory} max={1024 * 100} color={accentHex} height={36} />
            <Sparkline data={netUpHistory} max={1024 * 50} color="#6366f1" height={36} />
          </div>
        </div>
      </div>

      {/* Row 2: 3 Clean Operational Panels (no nested cards-inside-cards) */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Top Apps */}
        <section className="surface-card p-5 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-2 mb-4">
              <h3 className="text-sm font-semibold text-slate-100">
                {t(language, "topApps")}
              </h3>
              <div className="inline-flex rounded-lg bg-slate-950 border border-slate-800 p-0.5 text-[11px]">
                <button
                  type="button"
                  onClick={() => setTopMetric("ram")}
                  className={`px-2 py-0.5 rounded-md font-medium cursor-pointer transition-colors ${
                    topMetric === "ram" ? "bg-slate-800 text-slate-100" : "text-slate-500 hover:text-slate-200"
                  }`}
                >
                  RAM
                </button>
                <button
                  type="button"
                  onClick={() => setTopMetric("cpu")}
                  className={`px-2 py-0.5 rounded-md font-medium cursor-pointer transition-colors ${
                    topMetric === "cpu" ? "bg-slate-800 text-slate-100" : "text-slate-500 hover:text-slate-200"
                  }`}
                >
                  CPU
                </button>
              </div>
            </div>

            <div className="space-y-3">
              {sortedTopApps.map((proc) => {
                const ratio =
                  topMetric === "cpu"
                    ? Math.min(100, proc.cpuUsage)
                    : Math.min(100, (proc.memoryBytes / maxTopMem) * 100);
                return (
                  <div key={proc.name} className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs gap-2">
                      <span className="font-medium text-slate-200 truncate">{proc.name}</span>
                      <span className="font-mono text-[11px] text-slate-400 shrink-0 tabular-nums">
                        {topMetric === "cpu"
                          ? `${proc.cpuUsage.toFixed(1)}%`
                          : formatBytes(proc.memoryBytes)}
                      </span>
                    </div>
                    <div className="w-full h-1 bg-slate-800 rounded-full overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all duration-300"
                        style={{
                          width: `${Math.max(3, ratio)}%`,
                          backgroundColor: topMetric === "cpu" ? "#f59e0b" : accentHex,
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <button
            type="button"
            onClick={() => onNavigate("processes")}
            className="mt-5 pt-3 border-t border-slate-800 flex items-center justify-between text-xs font-medium text-slate-400 hover:text-slate-100 transition-colors cursor-pointer"
          >
            <span>
              {en
                ? `View all ${snapshot.processCount} processes`
                : `Lihat ${snapshot.processCount} proses`}
            </span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </section>

        {/* Storage & SSD */}
        <section className="surface-card p-5 flex flex-col justify-between">
          <div className="space-y-4">
            <div className="flex items-baseline justify-between gap-2">
              <h3 className="text-sm font-semibold text-slate-100">
                {t(language, "storageHealth")}
              </h3>
              <span className="text-xs text-slate-500">
                {snapshot.disks.length} {en ? "drives" : "partisi"}
              </span>
            </div>

            <div className="space-y-3.5">
              {snapshot.disks.map((d, idx) => {
                const barColor =
                  d.usedPercent > 90
                    ? "bg-rose-500"
                    : d.usedPercent > 80
                    ? "bg-amber-500"
                    : "bg-teal-500";
                return (
                  <div key={`${d.mountPoint}-${idx}`} className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-slate-200 truncate">
                        <span className="font-mono text-slate-100">{d.mountPoint}</span>{" "}
                        <span className="text-slate-400 font-normal">{d.name || "Local Disk"}</span>
                      </span>
                      <span className="font-mono text-[11px] text-slate-300 tabular-nums shrink-0">
                        {d.usedPercent.toFixed(1)}%
                      </span>
                    </div>
                    <div className="w-full h-1.5 bg-slate-800 rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full ${barColor}`}
                        style={{ width: `${Math.min(100, d.usedPercent)}%` }}
                      />
                    </div>
                    <div className="flex justify-between text-[11px] text-slate-500 font-mono tabular-nums">
                      <span>{formatBytes(d.usedSpace)} {en ? "used" : "terpakai"}</span>
                      <span>{formatBytes(d.availableSpace)} {en ? "free" : "kosong"}</span>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="pt-3 border-t border-slate-800 flex items-center justify-between gap-2 text-xs">
              <div>
                <div className="text-[11px] text-slate-500">
                  {en ? "Cleanable cache" : "Estimasi sampah / cache"}
                </div>
                <div className="font-mono font-semibold text-slate-100 tabular-nums mt-0.5">
                  {cleanableBytes != null ? formatBytes(cleanableBytes) : "..."}
                </div>
              </div>
              <button
                type="button"
                onClick={handleQuickCleanTemp}
                className="px-3 py-1.5 rounded-lg border border-slate-700 hover:bg-slate-800 text-xs font-medium text-slate-200 transition-colors cursor-pointer shrink-0"
              >
                {en ? "Clean" : "Bersihkan"}
              </button>
            </div>

            {diskHealth.length > 0 && (
              <div className="divide-y divide-slate-800/80 border-t border-slate-800">
                {diskHealth.slice(0, 2).map((dh, i) => (
                  <div
                    key={`${dh.friendlyName}-${i}`}
                    className="flex items-center justify-between text-xs pt-2.5 gap-2"
                  >
                    <span className="text-slate-300 truncate">
                      {dh.friendlyName}
                      {dh.temperatureC != null && (
                        <span className="text-slate-500 font-mono ml-1.5">
                          · {formatTemp(dh.temperatureC, tempUnit)}
                        </span>
                      )}
                    </span>
                    <span
                      className={`text-[11px] font-medium shrink-0 ${
                        dh.healthStatus.toLowerCase() === "healthy"
                          ? "text-emerald-400"
                          : dh.healthStatus.toLowerCase().includes("warn")
                          ? "text-amber-400"
                          : "text-rose-400"
                      }`}
                    >
                      {dh.healthStatus}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => onNavigate("storage")}
            className="mt-5 pt-3 border-t border-slate-800 flex items-center justify-between text-xs font-medium text-slate-400 hover:text-slate-100 transition-colors cursor-pointer"
          >
            <span>{en ? "Open Storage & Cleaner" : "Buka Storage & Cleaner"}</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </section>

        {/* Security & Privacy */}
        <section className="surface-card p-5 flex flex-col justify-between">
          <div className="space-y-4">
            <div className="flex items-baseline justify-between gap-2">
              <h3 className="text-sm font-semibold text-slate-100">
                {t(language, "secPrivacy")}
              </h3>
              {securityAudit && (
                <span className="font-mono text-xs font-semibold tabular-nums text-slate-300">
                  {securityAudit.score}/100
                </span>
              )}
            </div>

            <div className="divide-y divide-slate-800/80">
              {securityAudit ? (
                securityAudit.checks.slice(0, 5).map((chk) => (
                  <div
                    key={chk.id}
                    className="flex items-center justify-between gap-3 py-2.5 first:pt-0 text-xs"
                  >
                    <span className="text-slate-300 truncate">{chk.title}</span>
                    <span className="shrink-0 flex items-center gap-1 text-[11px] font-medium">
                      {chk.status === "ok" && (
                        <>
                          <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
                          <span className="text-emerald-400">{en ? "OK" : "Aman"}</span>
                        </>
                      )}
                      {chk.status === "warning" && (
                        <>
                          <AlertTriangle className="w-3.5 h-3.5 text-amber-400" />
                          <span className="text-amber-400">{en ? "Check" : "Cek"}</span>
                        </>
                      )}
                      {chk.status === "critical" && (
                        <>
                          <ShieldAlert className="w-3.5 h-3.5 text-rose-400" />
                          <span className="text-rose-400">{en ? "Critical" : "Kritis"}</span>
                        </>
                      )}
                      {chk.status === "unknown" && (
                        <span className="text-slate-500">Info</span>
                      )}
                    </span>
                  </div>
                ))
              ) : (
                <div className="text-xs text-slate-500 py-6 text-center">
                  {en ? "Running security check..." : "Menjalankan audit keamanan..."}
                </div>
              )}

              <div className="flex items-center justify-between gap-3 py-2.5 text-xs">
                <span className="text-slate-300">
                  {en ? "Camera & Microphone" : "Kamera & Mikrofon"}
                </span>
                {activePrivacy.length > 0 ? (
                  <span className="text-[11px] font-medium text-rose-400">
                    {activePrivacy.length} {en ? "in use" : "aktif"}
                  </span>
                ) : (
                  <span className="text-[11px] font-medium text-emerald-400">
                    {en ? "Idle" : "Tidak dipakai"}
                  </span>
                )}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => onNavigate("security")}
            className="mt-5 pt-3 border-t border-slate-800 flex items-center justify-between text-xs font-medium text-slate-400 hover:text-slate-100 transition-colors cursor-pointer"
          >
            <span>{en ? "Open Security Center" : "Buka Pusat Keamanan"}</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </section>
      </div>

      {/* Row 3: Per-thread CPU & Network/Battery Details */}
      {!compactMode && (
        <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
          <section className="xl:col-span-2 surface-card p-5 flex flex-col justify-between gap-4">
            <div>
              <div className="flex items-baseline justify-between mb-4">
                <h3 className="text-sm font-semibold text-slate-100">
                  {t(language, "perThreadCpu")}
                </h3>
                <span className="text-xs text-slate-500 font-mono tabular-nums">
                  {snapshot.physicalCores}C / {snapshot.cpuCores.length}T
                </span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-x-5 gap-y-3.5">
                {snapshot.cpuCores.map((load, i) => {
                  const color = load > 85 ? "#f43f5e" : load > 60 ? "#f59e0b" : accentHex;
                  return (
                    <div key={i} className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs font-mono tabular-nums">
                        <span className="text-slate-500">T{i}</span>
                        <span className="text-slate-200">{Math.round(load)}%</span>
                      </div>
                      <div className="h-1.5 w-full bg-slate-800 rounded-full overflow-hidden">
                        <div
                          className="h-full rounded-full transition-all duration-300"
                          style={{ width: `${Math.min(100, load)}%`, backgroundColor: color }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {snapshot.temperatures.length > 0 && (
              <div className="border-t border-slate-800 pt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-400">
                {snapshot.temperatures.slice(0, 6).map((tItem, idx) => (
                  <span key={idx} className="tabular-nums">
                    {tItem.label}:{" "}
                    <span className="font-mono font-medium text-slate-200">
                      {formatTemp(tItem.celsius, tempUnit)}
                    </span>
                  </span>
                ))}
              </div>
            )}
          </section>

          <section className="surface-card p-5 flex flex-col justify-between">
            <div>
              <h3 className="text-sm font-semibold text-slate-100 mb-3">
                {t(language, "netBattery")}
              </h3>
              <dl className="divide-y divide-slate-800/80 text-xs">
                <div className="py-2.5 flex justify-between gap-2">
                  <dt className="text-slate-400">Wi-Fi</dt>
                  <dd className="font-medium text-slate-200 truncate">
                    {netDiag?.wifiConnected
                      ? `${netDiag.ssid}${netDiag.signalPercent != null ? ` (${netDiag.signalPercent}%)` : ""}`
                      : "Ethernet / Offline"}
                  </dd>
                </div>
                <div className="py-2.5 flex justify-between gap-2">
                  <dt className="text-slate-400">Gateway</dt>
                  <dd className="font-mono text-slate-200 truncate">
                    {netDiag?.gateway || "-"}
                  </dd>
                </div>
                <div className="py-2.5 flex justify-between gap-2">
                  <dt className="text-slate-400">Ping 1.1.1.1 / 8.8.8.8</dt>
                  <dd className="font-mono tabular-nums text-emerald-400">
                    {netDiag?.pingCloudflareMs != null ? `${netDiag.pingCloudflareMs}ms` : "-"} /{" "}
                    {netDiag?.pingGoogleMs != null ? `${netDiag.pingGoogleMs}ms` : "-"}
                  </dd>
                </div>
                <div className="py-2.5 flex justify-between gap-2">
                  <dt className="text-slate-400">{en ? "Battery / Startup" : "Baterai / Startup"}</dt>
                  <dd className="font-mono tabular-nums text-slate-200">
                    {batteryHealth?.hasBattery
                      ? `${batteryHealth.cycleCount != null ? `${batteryHealth.cycleCount} cyc` : "Active"}`
                      : "AC"}
                    {startupCount != null ? ` · ${startupCount} startup` : ""}
                  </dd>
                </div>
              </dl>
            </div>

            <button
              type="button"
              onClick={() => onNavigate("health", "specs")}
              className="mt-4 pt-3 border-t border-slate-800 flex items-center justify-between text-xs font-medium text-slate-400 hover:text-slate-100 transition-colors cursor-pointer"
            >
              <span>{en ? "Hardware specs" : "Spesifikasi perangkat"}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </section>
        </div>
      )}

      {/* Row 4: 24-Hour Telemetry Chart */}
      {!compactMode && (
        <HistoryChart24h
          language={language}
          accentHex={accentHex}
          liveCpu={snapshot.cpuUsage}
          liveRam={snapshot.memoryPercent}
        />
      )}
    </div>
  );
};
