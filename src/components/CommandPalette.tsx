import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Search,
  Activity,
  Cpu,
  HardDrive,
  ShieldCheck,
  Wrench,
  HelpCircle,
  Globe,
  FileDown,
  Flame,
  PictureInPicture2,
  Sun,
  Shield,
  CornerDownLeft,
  MemoryStick,
  Stethoscope,
  BatteryCharging,
  Monitor,
  Radar,
  Lock,
  Package,
  FileSearch,
  FileCheck2,
  EyeOff,
  Settings,
  FolderOpen,
  History,
  Usb,
  Download,
} from "lucide-react";
import { api } from "../api";
import type {
  AppLanguage,
  AuditEntry,
  IocEntry,
  NavTab,
  ProcessEntry,
  StartupItem,
} from "../types";
import { formatBytes } from "../utils/format";

export interface PaletteCommand {
  id: string;
  label: string;
  subtitle?: string;
  category: string;
  keywords: string;
  icon: React.ComponentType<{ className?: string; style?: React.CSSProperties }>;
  run: () => void;
}

const MAX_LIVE_PER_GROUP = 5;

interface CommandPaletteProps {
  language: AppLanguage;
  onClose: () => void;
  onNavigate: (tab: NavTab, subTab?: string) => void;
  onQuickAction: (action: string) => void;
  onTrimRam: () => void;
  onOpenDiagnose: () => void;
  onExportReport: () => void;
  onToggleFocus: () => void;
  onToggleWidget: () => void;
  onToggleLightMode: () => void;
}

export const CommandPalette: React.FC<CommandPaletteProps> = ({
  language,
  onClose,
  onNavigate,
  onQuickAction,
  onTrimRam,
  onOpenDiagnose,
  onExportReport,
  onToggleFocus,
  onToggleWidget,
  onToggleLightMode,
}) => {
  const en = language === "en";
  const [query, setQuery] = useState("");
  const [selectedIdx, setSelectedIdx] = useState(0);
  const [processes, setProcesses] = useState<ProcessEntry[]>([]);
  const [startupItems, setStartupItems] = useState<StartupItem[]>([]);
  const [iocEntries, setIocEntries] = useState<IocEntry[]>([]);
  const [auditEntries, setAuditEntries] = useState<AuditEntry[]>([]);
  const [indexing, setIndexing] = useState(true);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let disposed = false;
    setIndexing(true);
    void Promise.allSettled([
      api.getProcesses(),
      api.getStartupItems(),
      api.getIocWatchlist(),
      api.getAuditTrail({ limit: 40 }),
    ]).then(([procRes, startRes, iocRes, auditRes]) => {
      if (disposed) return;
      if (procRes.status === "fulfilled" && Array.isArray(procRes.value)) {
        setProcesses(procRes.value);
      }
      if (startRes.status === "fulfilled" && Array.isArray(startRes.value)) {
        setStartupItems(startRes.value);
      }
      if (iocRes.status === "fulfilled" && Array.isArray(iocRes.value?.entries)) {
        setIocEntries(iocRes.value.entries);
      }
      if (auditRes.status === "fulfilled" && Array.isArray(auditRes.value?.entries)) {
        setAuditEntries(auditRes.value.entries);
      }
      setIndexing(false);
    });
    return () => {
      disposed = true;
    };
  }, []);

  const commands = useMemo<PaletteCommand[]>(
    () => [
      { id: "nav_dash", label: en ? "Open System Overview (Dashboard)" : "Buka System Overview (Dashboard)", category: en ? "Navigation" : "Navigasi", keywords: "home dashboard overview cpu ram", icon: Activity, run: () => onNavigate("dashboard") },
      { id: "nav_proc", label: en ? "Open Process Manager & Dev Port Killer" : "Buka Process Manager & Dev Port Killer", category: en ? "Navigation" : "Navigasi", keywords: "task manager kill port 3000 5173 brave chrome ram", icon: Cpu, run: () => onNavigate("processes") },
      { id: "nav_bat", label: en ? "Open Battery Health & Live Power" : "Buka Battery Health & Daya Real-Time", category: "Hardware Health", keywords: "battery baterai watt voltage cycle health wake lock sleep power plan", icon: BatteryCharging, run: () => onNavigate("health", "battery") },
      { id: "nav_ssd", label: en ? "Open SSD / Storage Health (S.M.A.R.T.)" : "Buka SSD / Storage Health (S.M.A.R.T.)", category: "Hardware Health", keywords: "ssd hdd nvme sata smart wear temp suhu disk health", icon: HardDrive, run: () => onNavigate("health", "ssd") },
      { id: "nav_ram", label: en ? "Open RAM Health & DIMM Slots" : "Buka RAM Health & Detail Slot DIMM", category: "Hardware Health", keywords: "ram memory dimm ddr5 ddr4 commit charge whea mdsched pressure", icon: MemoryStick, run: () => onNavigate("health", "ram") },
      { id: "nav_therm", label: en ? "Open Thermal, GPU Driver & Refresh Rate" : "Buka Thermal, Driver GPU & Refresh Rate", category: "Hardware Health", keywords: "thermal suhu throttling gpu driver refresh rate hz 60 144 display", icon: Flame, run: () => onNavigate("health", "thermal") },
      { id: "nav_stab", label: en ? "Open System Stability & Crash History" : "Buka Stabilitas Sistem & Riwayat Crash", category: "Hardware Health", keywords: "stability stabilitas crash hang bsod bugcheck kernel power 41", icon: Shield, run: () => onNavigate("health", "stability") },
      { id: "nav_specs", label: en ? "Open Device Specifications" : "Buka Spesifikasi Perangkat", category: "Hardware Health", keywords: "specs spesifikasi hardware cpu gpu bios motherboard os", icon: Monitor, run: () => onNavigate("health", "specs") },
      { id: "nav_stor", label: en ? "Open Safe Cleaner" : "Buka Safe Cleaner", category: "Storage & Clean", keywords: "disk cleaner sampah temp recycle bin", icon: HardDrive, run: () => onNavigate("storage", "cleaner") },
      { id: "nav_locks", label: en ? "Open File Lock Hunter" : "Buka File Lock Hunter", category: "Storage & Clean", keywords: "file lock unlock pengunci restart manager", icon: Lock, run: () => onNavigate("storage", "locks") },
      { id: "nav_apps", label: en ? "Open Installed Apps & Winget Updater" : "Buka Installed Apps & Winget Updater", category: "Storage & Clean", keywords: "installed apps uninstall winget update", icon: Package, run: () => onNavigate("storage", "apps") },
      { id: "nav_sec", label: en ? "Open Security Audit & Watchdog" : "Buka Audit Keamanan & Watchdog", category: "Security", keywords: "security defender audit watchdog threat startup", icon: ShieldCheck, run: () => onNavigate("security", "audit") },
      { id: "nav_dns", label: en ? "Open DNS Speed Switcher & Hosts Shield" : "Buka DNS Speed Switcher & Hosts Shield", category: "Security", keywords: "dns cloudflare adguard hosts hijack", icon: Globe, run: () => onNavigate("security", "dns") },
      { id: "nav_scan", label: en ? "Open Antivirus Scan (Quick / Full / Custom)" : "Buka Pemindaian Antivirus (Quick / Full / Custom)", category: "Security", keywords: "antivirus defender scan virus quick full custom folder file status riwayat history", icon: Radar, run: () => onNavigate("scan") },
      { id: "nav_vt", label: en ? "Open File Scanner (VirusTotal)" : "Buka File Scanner (VirusTotal)", category: "Security", keywords: "virustotal vt hash sha256 blake3 scanner", icon: FileSearch, run: () => onNavigate("security", "scanner") },
      { id: "nav_evidence", label: en ? "Open Evidence Pack (Case-Ready Report)" : "Buka Evidence Pack (Laporan Siap Kasus)", category: en ? "Evidence & Baseline" : "Bukti & Baseline", keywords: "evidence bukti pack manifest sha256 redact case laporan", icon: FileCheck2, run: () => onNavigate("workbench", "evidence") },
      { id: "nav_baseline", label: en ? "Open Baseline Snapshot & Drift Diff" : "Buka Baseline Snapshot & Drift Diff", category: en ? "Evidence & Baseline" : "Bukti & Baseline", keywords: "baseline snapshot drift diff perubahan konfigurasi", icon: FileCheck2, run: () => onNavigate("workbench", "baseline") },
      { id: "nav_audit", label: en ? "Open Audit Trail (Local Action Log)" : "Buka Audit Trail (Log Aksi Lokal)", category: en ? "Evidence & Baseline" : "Bukti & Baseline", keywords: "audit trail log riwayat aksi jsonl csv", icon: FileCheck2, run: () => onNavigate("workbench", "audit") },
      { id: "nav_hardening", label: en ? "Open Hardening Checklist" : "Buka Hardening Checklist", category: en ? "Evidence & Baseline" : "Bukti & Baseline", keywords: "hardening checklist uac defender firewall bitlocker secure boot tpm smb rdp smartscreen", icon: FileCheck2, run: () => onNavigate("workbench", "hardening") },
      { id: "nav_alert_rules", label: en ? "Open Custom Alert Rules" : "Buka Aturan Alert Kustom", category: en ? "Evidence & Baseline" : "Bukti & Baseline", keywords: "alert rules cpu ram temp disk battery hosts startup port baseline drift notification", icon: FileCheck2, run: () => onNavigate("workbench", "alerts") },
      { id: "nav_ioc", label: en ? "Open IOC Watchlist" : "Buka Watchlist IOC", category: en ? "Evidence & Baseline" : "Bukti & Baseline", keywords: "ioc watchlist hash filename ip port indicator compromise csv json scan", icon: FileCheck2, run: () => onNavigate("workbench", "ioc") },
      { id: "nav_folder", label: en ? "Open Folder Scan (Snapshot + Diff)" : "Buka Pindai Folder (Snapshot + Perubahan)", category: en ? "Evidence & Baseline" : "Bukti & Baseline", keywords: "folder scan snapshot hash sha256 diff perubahan integritas berkas", icon: FolderOpen, run: () => onNavigate("workbench", "folder") },
      { id: "nav_usb", label: en ? "Open USB Device History (Manual)" : "Buka Riwayat Perangkat USB (Manual)", category: en ? "Evidence & Baseline" : "Bukti & Baseline", keywords: "usb history registry usbstor flashdisk perangkat riwayat", icon: Usb, run: () => onNavigate("workbench", "usb") },
      { id: "nav_reports", label: en ? "Open Report Template, CSV Export & Backup" : "Buka Template Laporan, Ekspor CSV & Backup", category: en ? "Evidence & Baseline" : "Bukti & Baseline", keywords: "report template csv export process connections startup kop pdf backup restore", icon: Download, run: () => onNavigate("workbench", "reports") },
      { id: "nav_tools", label: en ? "Open Auto-Booster & Quick Actions" : "Buka Auto-Booster & Aksi Cepat", category: "System Tools", keywords: "auto booster game rules power plan quick action", icon: Wrench, run: () => onNavigate("tools", "booster") },
      { id: "nav_priv", label: en ? "Open Privacy Hardening Tweaker" : "Buka Privacy Hardening Tweaker", category: "System Tools", keywords: "privacy telemetry hardening windows", icon: EyeOff, run: () => onNavigate("tools", "privacy") },
      { id: "nav_help", label: en ? "Open Help, Guide & Tutorial" : "Buka Bantuan, Panduan & Tutorial", category: en ? "Navigation" : "Navigasi", keywords: "help tutorial faq guide shortcut github", icon: HelpCircle, run: () => onNavigate("help") },
      { id: "nav_settings", label: en ? "Open Application Settings & Widget Studio" : "Buka Pengaturan Aplikasi & Widget Studio", category: en ? "Navigation" : "Navigasi", keywords: "settings pengaturan tema widget hud opacity tray alert startup", icon: Settings, run: () => onNavigate("settings") },
      { id: "act_diag", label: en ? 'Quick Diagnose: "Why Is My Laptop Slow / Hot?"' : 'Diagnosa Cepat: "Kenapa Laptop Lemot / Panas?"', category: en ? "Quick Action" : "Aksi Cepat", keywords: "diagnose diagnosa lemot panas slow hot lag bottleneck", icon: Stethoscope, run: onOpenDiagnose },
      { id: "act_ram", label: en ? "Safe RAM Trim (Free Idle Working Sets)" : "Trim RAM Aman (Bebaskan Memori Mengendap)", category: en ? "Quick Action" : "Aksi Cepat", keywords: "ram trim memory free clean boost working set", icon: MemoryStick, run: onTrimRam },
      { id: "act_mdsched", label: en ? "Open Windows Memory Diagnostic (mdsched)" : "Buka Windows Memory Diagnostic (mdsched)", category: en ? "Quick Action" : "Aksi Cepat", keywords: "mdsched memory test tes ram diagnostic bsod", icon: MemoryStick, run: () => onQuickAction("open_memory_diagnostic") },
      { id: "act_focus", label: en ? "Toggle Focus / Gaming Mode" : "Toggle Focus / Gaming Mode", category: en ? "Quick Action" : "Aksi Cepat", keywords: "focus gaming high performance hud", icon: Flame, run: onToggleFocus },
      { id: "act_widget", label: en ? "Toggle Mini Floating HUD Widget" : "Toggle Mini Floating HUD Widget", category: en ? "Quick Action" : "Aksi Cepat", keywords: "widget hud overlay floating", icon: PictureInPicture2, run: onToggleWidget },
      { id: "act_dns", label: en ? "Flush Windows DNS Cache" : "Flush DNS Cache Windows", category: en ? "Quick Action" : "Aksi Cepat", keywords: "dns flush internet jaringan network", icon: Globe, run: () => onQuickAction("flush_dns") },
      { id: "act_def", label: en ? "Run Windows Defender Quick Scan" : "Jalankan Windows Defender Quick Scan", category: en ? "Quick Action" : "Aksi Cepat", keywords: "defender antivirus scan virus", icon: Shield, run: () => onQuickAction("defender_quick_scan") },
      { id: "act_rep", label: en ? "Export Device Health Report (HTML)" : "Export Device Health Report (HTML)", category: en ? "Quick Action" : "Aksi Cepat", keywords: "export report html laporan kesehatan", icon: FileDown, run: onExportReport },
      { id: "act_theme", label: en ? "Switch Dark Mode / Light Mode" : "Ganti Dark Mode / Light Mode", category: en ? "Appearance" : "Tampilan", keywords: "theme dark light mode warna", icon: Sun, run: onToggleLightMode },
    ],
    [en, onNavigate, onQuickAction, onTrimRam, onOpenDiagnose, onExportReport, onToggleFocus, onToggleWidget, onToggleLightMode]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return commands;

    const staticMatches = commands.filter(
      (c) =>
        c.label.toLowerCase().includes(q) ||
        c.category.toLowerCase().includes(q) ||
        c.keywords.toLowerCase().includes(q)
    );

    const procMatches: PaletteCommand[] = [];
    for (const p of processes) {
      if (procMatches.length >= MAX_LIVE_PER_GROUP) break;
      const hay = `${p.name} ${p.pid} ${p.exePath}`.toLowerCase();
      if (!hay.includes(q)) continue;
      procMatches.push({
        id: `proc_${p.pid}_${p.name}`,
        label: p.name,
        subtitle: `PID ${p.pid} · ${formatBytes(p.memoryBytes)}${p.exePath ? ` · ${p.exePath}` : ""}`,
        category: en ? "Process" : "Proses",
        keywords: hay,
        icon: Cpu,
        run: () => onNavigate("processes"),
      });
    }

    const startupMatches: PaletteCommand[] = [];
    for (const s of startupItems) {
      if (startupMatches.length >= MAX_LIVE_PER_GROUP) break;
      const hay = `${s.name} ${s.command} ${s.publisher} ${s.location}`.toLowerCase();
      if (!hay.includes(q)) continue;
      startupMatches.push({
        id: `startup_${s.id}`,
        label: s.name,
        subtitle: [s.publisher || s.scope, s.command].filter(Boolean).join(" · "),
        category: "Startup",
        keywords: hay,
        icon: ShieldCheck,
        run: () => onNavigate("security", "startup"),
      });
    }

    const iocMatches: PaletteCommand[] = [];
    for (const item of iocEntries) {
      if (iocMatches.length >= MAX_LIVE_PER_GROUP) break;
      const hay = `${item.sha256} ${item.filename} ${item.remoteIp} ${item.port ?? ""} ${item.note} ${item.source}`.toLowerCase();
      if (!hay.includes(q)) continue;
      const primary =
        item.filename ||
        item.remoteIp ||
        (item.sha256 ? `${item.sha256.slice(0, 16)}…` : "") ||
        (item.port !== null ? `Port ${item.port}` : item.id);
      const subParts = [
        item.sha256 ? `SHA-256 ${item.sha256.slice(0, 12)}…` : "",
        item.remoteIp,
        item.port !== null ? `:${item.port}` : "",
        item.note,
      ].filter(Boolean);
      iocMatches.push({
        id: `ioc_${item.id}`,
        label: primary,
        subtitle: subParts.join(" · "),
        category: "IOC",
        keywords: hay,
        icon: Radar,
        run: () => onNavigate("workbench", "ioc"),
      });
    }

    const auditMatches: PaletteCommand[] = [];
    for (let i = 0; i < auditEntries.length; i += 1) {
      if (auditMatches.length >= MAX_LIVE_PER_GROUP) break;
      const a = auditEntries[i];
      const hay = `${a.action} ${a.target} ${a.paramsSummary} ${a.result} ${a.ts}`.toLowerCase();
      if (!hay.includes(q)) continue;
      auditMatches.push({
        id: `audit_${a.ts}_${a.action}_${i}`,
        label: `${a.action}${a.target ? ` — ${a.target}` : ""}`,
        subtitle: [a.result, a.ts.slice(0, 19).replace("T", " "), a.paramsSummary].filter(Boolean).join(" · "),
        category: en ? "Audit" : "Jejak Audit",
        keywords: hay,
        icon: History,
        run: () => onNavigate("workbench", "audit"),
      });
    }

    return [...staticMatches, ...procMatches, ...startupMatches, ...iocMatches, ...auditMatches];
  }, [commands, query, processes, startupItems, iocEntries, auditEntries, en, onNavigate]);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  const itemRefs = useRef<(HTMLButtonElement | null)[]>([]);

  useEffect(() => {
    setSelectedIdx(0);
  }, [query]);

  useEffect(() => {
    itemRefs.current[selectedIdx]?.scrollIntoView({ block: "nearest" });
  }, [selectedIdx]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
      } else if (e.key === "ArrowDown") {
        e.preventDefault();
        setSelectedIdx((prev) => (prev + 1) % Math.max(filtered.length, 1));
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        setSelectedIdx((prev) => (prev - 1 + Math.max(filtered.length, 1)) % Math.max(filtered.length, 1));
      } else if (e.key === "Enter" && filtered[selectedIdx]) {
        e.preventDefault();
        filtered[selectedIdx].run();
        onClose();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [filtered, selectedIdx, onClose]);

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 bg-black/60 flex items-start justify-center pt-20 p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-xl rounded-lg bg-slate-900 border border-slate-700 shadow-md overflow-hidden"
      >
        <div className="flex items-center gap-2.5 px-4 py-3 border-b border-slate-800">
          <Search className="w-4 h-4 text-slate-400 shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={
              en
                ? "Search commands, processes, startup items, IOCs, or audit logs..."
                : "Cari perintah, proses, startup, IOC, atau jejak audit..."
            }
            className="flex-1 bg-transparent text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none"
          />
          <kbd className="px-1.5 py-0.5 rounded bg-slate-800 text-[10px] font-mono text-slate-400">
            ESC
          </kbd>
        </div>

        <div className="max-h-80 overflow-y-auto p-1.5">
          {filtered.map((cmd, idx) => {
            const Icon = cmd.icon;
            const active = idx === selectedIdx;
            return (
              <button
                key={cmd.id}
                ref={(el) => {
                  itemRefs.current[idx] = el;
                }}
                onMouseEnter={() => setSelectedIdx(idx)}
                onClick={() => {
                  cmd.run();
                  onClose();
                }}
                className={`w-full flex items-center justify-between gap-3 px-3 py-2 rounded-lg text-left text-xs transition cursor-pointer ${
                  active
                    ? "bg-slate-800 text-slate-50 font-semibold"
                    : "text-slate-300 hover:bg-slate-800/50"
                }`}
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <Icon
                    className="w-4 h-4 shrink-0"
                    style={active ? { color: "var(--accent-hex)" } : undefined}
                  />
                  <span className="min-w-0">
                    <span className="block truncate">{cmd.label}</span>
                    {cmd.subtitle && (
                      <span className="block truncate text-[10.5px] font-normal font-mono text-slate-400 tabular-nums">
                        {cmd.subtitle}
                      </span>
                    )}
                  </span>
                </span>
                <span className="flex items-center gap-2 shrink-0 text-[10px] text-slate-500">
                  <span>{cmd.category}</span>
                  {active && <CornerDownLeft className="w-3 h-3 text-slate-400" />}
                </span>
              </button>
            );
          })}
          {filtered.length === 0 && (
            <div className="py-8 text-center text-xs text-slate-500">
              {en
                ? `No commands or records matching "${query}".`
                : `Tidak ada perintah atau data yang cocok dengan "${query}".`}
            </div>
          )}
        </div>

        <div className="px-4 py-2 border-t border-slate-800 bg-slate-950/40 flex flex-wrap items-center justify-between gap-2 text-[10.5px] text-slate-500">
          <span className="tabular-nums">
            {indexing
              ? en
                ? "Indexing live data..."
                : "Mengindeks data langsung..."
              : en
                ? `Indexed: ${processes.length} processes · ${startupItems.length} startup · ${iocEntries.length} IOC · ${auditEntries.length} audit`
                : `Terindeks: ${processes.length} proses · ${startupItems.length} startup · ${iocEntries.length} IOC · ${auditEntries.length} audit`}
          </span>
          <span className="font-mono">↑↓ · Enter</span>
        </div>
      </div>
    </div>
  );
};
