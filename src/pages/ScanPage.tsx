import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  FileSearch,
  FolderOpen,
  HardDrive,
  History,
  Loader2,
  Radar,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  XCircle,
  Zap,
} from "lucide-react";
import { api } from "../api";
import type {
  AppLanguage,
  DefenderScanHistoryEntry,
  DefenderScanOutcome,
  DefenderScanState,
  DefenderScanType,
  DefenderStatus,
} from "../types";

interface ScanPageProps {
  language: AppLanguage;
  onToast: (type: "success" | "error" | "info", text: string) => void;
}

const SCAN_TYPE_LABEL: Record<DefenderScanType, { id: string; en: string }> = {
  quick: { id: "Quick Scan", en: "Quick Scan" },
  full: { id: "Full Scan", en: "Full Scan" },
  custom: { id: "Custom Scan", en: "Custom Scan" },
};

function scanTypeLabel(type: string, en: boolean): string {
  const known = SCAN_TYPE_LABEL[type as DefenderScanType];
  if (known) return en ? known.en : known.id;
  return type || "-";
}

function outcomeMeta(outcome: DefenderScanOutcome | string, en: boolean) {
  switch (outcome) {
    case "running":
      return {
        label: en ? "Running" : "Berjalan",
        cls: "bg-cyan-500/12 text-cyan-300 border-cyan-500/35",
      };
    case "clean":
      return {
        label: en ? "Clean" : "Bersih",
        cls: "bg-emerald-500/12 text-emerald-400 border-emerald-500/35",
      };
    case "threats_found":
      return {
        label: en ? "Threats Found" : "Ancaman Ditemukan",
        cls: "bg-rose-500/12 text-rose-300 border-rose-500/35",
      };
    case "failed":
      return {
        label: en ? "Failed" : "Gagal",
        cls: "bg-amber-500/12 text-amber-300 border-amber-500/35",
      };
    default:
      return {
        label: en ? "Ready" : "Siap",
        cls: "bg-slate-950 text-slate-300 border-slate-800",
      };
  }
}

function parseLocalTime(value: string | null | undefined): number | null {
  if (!value) return null;
  const ms = new Date(value.replace(" ", "T")).getTime();
  return Number.isFinite(ms) ? ms : null;
}

function formatDuration(totalSeconds: number): string {
  const s = Math.max(0, Math.round(totalSeconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  if (h > 0) return `${h}h ${m}m ${sec}s`;
  if (m > 0) return `${m}m ${sec}s`;
  return `${sec}s`;
}

export const ScanPage: React.FC<ScanPageProps> = ({ language, onToast }) => {
  const en = language === "en";
  const [scan, setScan] = useState<DefenderScanState | null>(null);
  const [history, setHistory] = useState<DefenderScanHistoryEntry[]>([]);
  const [status, setStatus] = useState<DefenderStatus | null>(null);
  const [loadingStatus, setLoadingStatus] = useState(false);
  const [starting, setStarting] = useState(false);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [driveLetter, setDriveLetter] = useState("C");

  const refreshScan = useCallback(async () => {
    try {
      setScan(await api.getDefenderScanStatus());
    } catch (e) {
      onToast("error", String(e));
    }
  }, [onToast]);

  const refreshHistory = useCallback(async () => {
    try {
      setHistory(await api.getDefenderScanHistory());
    } catch {
      // Riwayat bersifat pelengkap; jangan ganggu alur utama.
    }
  }, []);

  const refreshStatus = useCallback(async () => {
    setLoadingStatus(true);
    try {
      setStatus(await api.getDefenderStatus());
    } catch (e) {
      onToast("error", String(e));
    } finally {
      setLoadingStatus(false);
    }
  }, [onToast]);

  useEffect(() => {
    void refreshScan();
    void refreshHistory();
    void refreshStatus();
  }, [refreshScan, refreshHistory, refreshStatus]);

  const running = Boolean(scan?.running);

  useEffect(() => {
    if (!running) return;
    setNowMs(Date.now());
    const timer = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [running]);

  useEffect(() => {
    if (!running) return;
    let cancelled = false;
    let inFlight = false;
    const poll = async () => {
      if (inFlight) return;
      inFlight = true;
      try {
        const next = await api.getDefenderScanStatus();
        if (cancelled) return;
        setScan(next);
        if (!next.running) {
          void refreshHistory();
          void refreshStatus();
          onToast(
            next.outcome === "clean" ? "success" : "error",
            next.message ||
              (en ? "Scan finished." : "Pemindaian selesai.")
          );
        }
      } catch {
        // Coba lagi pada tick berikutnya.
      } finally {
        inFlight = false;
      }
    };
    const timer = window.setInterval(() => {
      void poll();
    }, 1000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [running, en, onToast, refreshHistory, refreshStatus]);

  const startScan = useCallback(
    async (scanType: DefenderScanType, path?: string) => {
      if (starting || running) return;
      setStarting(true);
      try {
        const next = await api.startDefenderScan(scanType, path);
        setScan(next);
        onToast(
          "info",
          en
            ? `${scanTypeLabel(scanType, true)} started in the background...`
            : `${scanTypeLabel(scanType, false)} dimulai di latar belakang...`
        );
      } catch (e) {
        onToast("error", String(e));
      } finally {
        setStarting(false);
      }
    },
    [starting, running, en, onToast]
  );

  const handleQuickScan = () => {
    void startScan("quick");
  };
  const handleFullScan = () => {
    void startScan("full");
  };
  const handleCustomFolder = async () => {
    const picked = await api.pickFolder(
      undefined,
      en ? "Select folder to scan" : "Pilih folder untuk dipindai"
    );
    if (picked) await startScan("custom", picked);
  };
  const handleCustomFile = async () => {
    const picked = await api.pickFile(
      en ? "Select file to scan" : "Pilih berkas untuk dipindai"
    );
    if (picked) await startScan("custom", picked);
  };

  const busy = running || starting;

  const elapsedSec = useMemo(() => {
    const start = parseLocalTime(scan?.startedAt);
    if (!start) return null;
    if (scan?.running) return Math.max(0, (nowMs - start) / 1000);
    const finish = parseLocalTime(scan?.finishedAt);
    return finish != null ? Math.max(0, (finish - start) / 1000) : null;
  }, [scan?.startedAt, scan?.finishedAt, scan?.running, nowMs]);

  const actionCards: {
    id: string;
    title: string;
    desc: string;
    icon: React.ComponentType<{ className?: string }>;
    tone: string;
    label: string;
    onClick: () => void;
  }[] = [
    {
      id: "quick",
      title: "Quick Scan",
      desc: en
        ? "Fast scan of common malware locations (startup, running processes, system folders). Usually under a minute."
        : "Pemindaian cepat lokasi malware umum (startup, proses aktif, folder sistem). Biasanya di bawah satu menit.",
      icon: Zap,
      tone: "text-cyan-400 bg-cyan-500/10 border-cyan-500/25",
      label: en ? "Start Quick Scan" : "Mulai Quick Scan",
      onClick: handleQuickScan,
    },
    {
      id: "full",
      title: "Full Scan",
      desc: en
        ? "Scans all drives and files on this PC. Thorough but can take a long time; you can keep using SandiDesk while it runs."
        : "Memindai seluruh drive dan berkas di PC ini. Menyeluruh namun bisa lama; Anda tetap bisa memakai SandiDesk selama berjalan.",
      icon: ShieldCheck,
      tone: "text-emerald-400 bg-emerald-500/10 border-emerald-500/25",
      label: en ? "Start Full Scan" : "Mulai Full Scan",
      onClick: handleFullScan,
    },
    {
      id: "custom_folder",
      title: en ? "Scan Folder" : "Pindai Folder",
      desc: en
        ? "Pick a specific folder (downloads, USB drive, project folder) for Windows Defender to scan."
        : "Pilih folder tertentu (unduhan, USB, folder proyek) untuk dipindai Windows Defender.",
      icon: FolderOpen,
      tone: "text-amber-400 bg-amber-500/10 border-amber-500/25",
      label: en ? "Choose Folder" : "Pilih Folder",
      onClick: () => {
        void handleCustomFolder();
      },
    },
    {
      id: "custom_file",
      title: en ? "Scan File" : "Pindai Berkas",
      desc: en
        ? "Scan a single file (installer, archive, document) before opening it."
        : "Pindai satu berkas (installer, arsip, dokumen) sebelum dibuka.",
      icon: FileSearch,
      tone: "text-violet-400 bg-violet-500/10 border-violet-500/25",
      label: en ? "Choose File" : "Pilih Berkas",
      onClick: () => {
        void handleCustomFile();
      },
    },
  ];

  const resultMeta = scan ? outcomeMeta(scan.outcome, en) : null;
  const statusBadge = !status
    ? { label: en ? "Loading..." : "Memuat...", cls: "bg-slate-950 text-slate-400 border-slate-800" }
    : status.available && status.antivirusEnabled
    ? { label: en ? "Protected" : "Terlindungi", cls: "bg-emerald-500/12 text-emerald-400 border-emerald-500/35" }
    : status.available
    ? { label: en ? "Attention" : "Perlu Perhatian", cls: "bg-amber-500/12 text-amber-300 border-amber-500/35" }
    : { label: en ? "Unavailable" : "Tidak Tersedia", cls: "bg-rose-500/12 text-rose-300 border-rose-500/35" };

  return (
    <div className="space-y-5 pb-6">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-[17px] font-semibold text-slate-50 tracking-tight flex items-center gap-2">
            <Radar className="w-4.5 h-4.5" style={{ color: "var(--accent-hex)" }} />
            {en ? "Antivirus Scan" : "Pemindaian Antivirus"}
          </h1>
          <p className="text-xs text-slate-400 mt-0.5">
            {en
              ? "Windows Defender powered: Quick Scan, Full Scan, and Custom Folder/File scan with live status and history."
              : "Didukung Windows Defender: Quick Scan, Full Scan, serta Pindai Folder/Berkas tertentu dengan status langsung dan riwayat."}
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            void refreshScan();
            void refreshHistory();
            void refreshStatus();
          }}
          disabled={loadingStatus}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-slate-900 hover:bg-slate-800 border border-slate-800 text-xs font-medium text-slate-200 cursor-pointer disabled:opacity-50"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loadingStatus ? "animate-spin" : ""}`} />
          {en ? "Refresh" : "Segarkan"}
        </button>
      </div>

      {/* Defender status card */}
      <div className="rounded-md bg-slate-900/75 border border-slate-800/80 p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 text-cyan-400" />
            <h2 className="text-sm font-bold text-slate-100">Windows Defender</h2>
          </div>
          <span className={`px-2.5 py-0.5 rounded text-[11px] font-semibold border ${statusBadge.cls}`}>
            {statusBadge.label}
          </span>
        </div>

        {status?.message && !status.signatureVersion && (
          <div className="rounded-md bg-amber-500/10 border border-amber-500/30 px-3 py-2 text-[11px] text-amber-200 flex items-start gap-2">
            <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
            <span className="break-words">{status.message}</span>
          </div>
        )}

        <div className="grid grid-cols-2 md:grid-cols-4 gap-2.5 text-xs">
          <div className="rounded-md bg-slate-950/70 border border-slate-800/80 p-3">
            <p className="text-[11px] text-slate-400">{en ? "Real-time Protection" : "Perlindungan Real-time"}</p>
            <p
              className={`text-sm font-bold mt-0.5 ${
                status?.realTimeProtectionEnabled ? "text-emerald-400" : "text-amber-300"
              }`}
            >
              {status ? (status.realTimeProtectionEnabled ? (en ? "Active" : "Aktif") : en ? "Off" : "Nonaktif") : "-"}
            </p>
          </div>
          <div className="rounded-md bg-slate-950/70 border border-slate-800/80 p-3">
            <p className="text-[11px] text-slate-400">{en ? "Tamper Protection" : "Perlindungan Tamper"}</p>
            <p
              className={`text-sm font-bold mt-0.5 ${
                status?.tamperProtected ? "text-emerald-400" : "text-slate-200"
              }`}
            >
              {status ? (status.tamperProtected ? (en ? "On" : "Aktif") : en ? "Off" : "Nonaktif") : "-"}
            </p>
          </div>
          <div className="rounded-md bg-slate-950/70 border border-slate-800/80 p-3">
            <p className="text-[11px] text-slate-400">{en ? "Security Intelligence" : "Definisi Keamanan"}</p>
            <p className="text-[11px] font-mono font-semibold text-slate-100 mt-0.5 truncate" title={status?.signatureVersion}>
              {status?.signatureVersion || "-"}
            </p>
            <p className="text-[10.5px] text-slate-500 mt-0.5">
              {status?.signatureAgeDays != null
                ? status.signatureAgeDays === 0
                  ? en
                    ? "Up to date today"
                    : "Terkini hari ini"
                  : en
                  ? `${status.signatureAgeDays} day(s) old`
                  : `${status.signatureAgeDays} hari lalu`
                : "-"}
            </p>
          </div>
          <div className="rounded-md bg-slate-950/70 border border-slate-800/80 p-3">
            <p className="text-[11px] text-slate-400">{en ? "Engine Version" : "Versi Engine"}</p>
            <p className="text-[11px] font-mono font-semibold text-slate-100 mt-0.5 truncate">
              {status?.engineVersion || "-"}
            </p>
            <p className="text-[10.5px] text-slate-500 mt-0.5">
              {en ? "Threats detected: " : "Ancaman terdeteksi: "}
              <span className={(status?.threatCount ?? 0) > 0 ? "text-rose-400 font-semibold" : "text-emerald-400 font-semibold"}>
                {status?.threatCount ?? 0}
              </span>
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
          <div className="rounded-md bg-slate-950/70 border border-slate-800/80 p-3 flex items-center justify-between gap-2">
            <div>
              <p className="text-[11px] text-slate-400">{en ? "Last Quick Scan" : "Quick Scan Terakhir"}</p>
              <p className="font-mono font-semibold text-slate-200 mt-0.5">{status?.lastQuickScan || "-"}</p>
            </div>
            {status?.quickScanAgeDays != null && (
              <span className="text-[10.5px] text-slate-400 shrink-0">
                {status.quickScanAgeDays === 0
                  ? en
                    ? "today"
                    : "hari ini"
                  : en
                  ? `${status.quickScanAgeDays}d ago`
                  : `${status.quickScanAgeDays} hari lalu`}
              </span>
            )}
          </div>
          <div className="rounded-md bg-slate-950/70 border border-slate-800/80 p-3 flex items-center justify-between gap-2">
            <div>
              <p className="text-[11px] text-slate-400">{en ? "Last Full Scan" : "Full Scan Terakhir"}</p>
              <p className="font-mono font-semibold text-slate-200 mt-0.5">
                {status?.lastFullScan || (en ? "Never" : "Belum pernah")}
              </p>
            </div>
            {status?.fullScanAgeDays != null && (
              <span className="text-[10.5px] text-slate-400 shrink-0">
                {status.fullScanAgeDays === 0
                  ? en
                    ? "today"
                    : "hari ini"
                  : en
                  ? `${status.fullScanAgeDays}d ago`
                  : `${status.fullScanAgeDays} hari lalu`}
              </span>
            )}
          </div>
        </div>

        {status && status.threats.length > 0 && (
          <div className="rounded-md bg-rose-500/10 border border-rose-500/30 p-3 space-y-1.5">
            <p className="text-[11px] font-semibold text-rose-200">
              {en ? "Recent threat detections" : "Deteksi ancaman terbaru"}
            </p>
            <div className="max-h-40 overflow-y-auto space-y-1 pr-1">
              {status.threats.map((t, idx) => (
                <div key={`${t.threatId}-${idx}`} className="text-[11px] text-rose-100/90 flex flex-wrap gap-x-2">
                  <span className="font-semibold">{t.threat || `Threat ${t.threatId}`}</span>
                  <span className="text-rose-300/70">ID {t.threatId}</span>
                  {t.initialDetectionTime && <span className="text-rose-300/70">{t.initialDetectionTime}</span>}
                  {t.resources.length > 0 && (
                    <span className="font-mono text-rose-200/80 truncate max-w-full" title={t.resources.join("\n")}>
                      {t.resources[0]}
                    </span>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Scan action cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {actionCards.map((card) => {
          const Icon = card.icon;
          return (
            <div
              key={card.id}
              className="rounded-md bg-slate-900/75 border border-slate-800/80 p-4 flex items-start gap-3"
            >
              <div className={`w-9 h-9 rounded-md border flex items-center justify-center shrink-0 ${card.tone}`}>
                <Icon className="w-4.5 h-4.5" />
              </div>
              <div className="min-w-0 flex-1 space-y-1.5">
                <div>
                  <h3 className="text-sm font-bold text-slate-100">{card.title}</h3>
                  <p className="text-[11px] text-slate-400 leading-relaxed mt-0.5">{card.desc}</p>
                </div>
                <button
                  type="button"
                  onClick={card.onClick}
                  disabled={busy}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold text-slate-950 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                  style={{ backgroundColor: "var(--accent-hex)" }}
                >
                  {starting && busy ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Icon className="w-3.5 h-3.5" />
                  )}
                  {card.label}
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Scan drive root */}
      <div className="rounded-md bg-slate-900/75 border border-slate-800/80 p-4 flex items-center gap-3">
        <div className="w-9 h-9 rounded-md border flex items-center justify-center shrink-0 text-cyan-400 bg-cyan-500/10 border border-cyan-500/25">
          <HardDrive className="w-4.5 h-4.5" />
        </div>
        <div className="min-w-0 flex-1 space-y-1.5">
          <div>
            <h3 className="text-sm font-bold text-slate-100">
              {en ? "Scan Drive (root)" : "Pindai Drive (root)"}
            </h3>
            <p className="text-[11px] text-slate-400 leading-relaxed mt-0.5">
              {en ? "Scan the root directory of a drive (C, D, E, ...)." : "Pindai root folder dari drive (C, D, E, ...)."}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <select
              value={driveLetter}
              onChange={(e) => setDriveLetter(e.target.value)}
              className="rounded-md bg-slate-950 border border-slate-800 px-2 py-1.5 text-xs text-slate-200"
            >
              {["C", "D", "E", "F"].map((letter) => (
                <option key={letter} value={letter}>
                  {letter}:\
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => void startScan("custom", driveLetter + ":\\")}
              disabled={busy}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold text-slate-950 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
              style={{ backgroundColor: "var(--accent-hex)" }}
            >
              {en ? "Scan" : "Pindai"}
            </button>
          </div>
        </div>
      </div>

      {/* Current / last scan status */}
      <div className="rounded-md bg-slate-900/75 border border-slate-800/80 p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Clock className="w-4 h-4 text-cyan-400" />
            <h2 className="text-sm font-bold text-slate-100">
              {en ? "Scan Status" : "Status Pemindaian"}
            </h2>
          </div>
          <div className="flex items-center gap-2">
            {elapsedSec != null && (
              <span className="text-[11px] text-slate-400 font-mono tabular-nums">
                {en ? "Duration" : "Durasi"}: {formatDuration(elapsedSec)}
              </span>
            )}
            {resultMeta && (
              <span className={`px-2.5 py-0.5 rounded text-[11px] font-semibold border ${resultMeta.cls}`}>
                {resultMeta.label}
              </span>
            )}
          </div>
        </div>

        {!scan || scan.outcome === "idle" ? (
          <p className="text-xs text-slate-400">
            {en
              ? "No scan yet. Pick one of the scan types above to begin."
              : "Belum ada pemindaian. Pilih salah satu jenis pemindaian di atas untuk memulai."}
          </p>
        ) : (
          <>
            <div
              className={`rounded-md border p-3.5 flex items-start gap-2.5 text-xs ${
                scan.outcome === "running"
                  ? "bg-cyan-500/10 border-cyan-500/30 text-cyan-100"
                  : scan.outcome === "clean"
                  ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-200"
                  : scan.outcome === "threats_found"
                  ? "bg-rose-500/10 border-rose-500/30 text-rose-200"
                  : "bg-amber-500/10 border-amber-500/30 text-amber-200"
              }`}
            >
              {scan.outcome === "running" ? (
                <Loader2 className="w-4 h-4 shrink-0 animate-spin mt-0.5" />
              ) : scan.outcome === "clean" ? (
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              ) : scan.outcome === "threats_found" ? (
                <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
              ) : (
                <XCircle className="w-4 h-4 shrink-0 mt-0.5" />
              )}
              <div className="min-w-0 space-y-1">
                <p className="font-semibold break-words">
                  {scanTypeLabel(scan.scanType, en)}
                  {scan.target ? ` - ${scan.target}` : ""}
                </p>
                <p className="text-[11px] opacity-90 break-words">{scan.message || "-"}</p>
                <p className="text-[10.5px] opacity-75 font-mono tabular-nums">
                  {scan.startedAt ? `${en ? "Started" : "Mulai"}: ${scan.startedAt}` : ""}
                  {scan.finishedAt ? `  |  ${en ? "Finished" : "Selesai"}: ${scan.finishedAt}` : ""}
                  {scan.exitCode != null ? `  |  exit=${scan.exitCode}` : ""}
                </p>
              </div>
            </div>

            {scan.output.length > 0 && (
              <details open={scan.running} className="rounded-md bg-slate-950/80 border border-slate-800/80">
                <summary className="px-3 py-2 text-[11px] font-semibold text-slate-300 cursor-pointer select-none">
                  {en ? "Scanner output" : "Output pemindai"} ({scan.output.length})
                </summary>
                <pre className="px-3 pb-3 max-h-56 overflow-auto whitespace-pre-wrap break-words font-mono text-[10.5px] leading-relaxed text-slate-300">
                  {scan.output.join("\n")}
                </pre>
              </details>
            )}
          </>
        )}
      </div>

      {/* History */}
      <div className="rounded-md bg-slate-900/75 border border-slate-800/80 p-5 space-y-3">
        <div className="flex items-center gap-2">
          <History className="w-4 h-4 text-cyan-400" />
          <h2 className="text-sm font-bold text-slate-100">
            {en ? "Scan History" : "Riwayat Pemindaian"}
          </h2>
          <span className="text-[11px] text-slate-500">
            ({history.length})
          </span>
        </div>
        {history.length === 0 ? (
          <p className="text-xs text-slate-400">
            {en
              ? "No scan history yet. Results are saved automatically (last 30 scans)."
              : "Belum ada riwayat pemindaian. Hasil tersimpan otomatis (30 pemindaian terakhir)."}
          </p>
        ) : (
          <div className="space-y-2">
            {history.map((entry) => {
              const meta = outcomeMeta(entry.outcome, en);
              const start = parseLocalTime(entry.startedAt);
              const finish = parseLocalTime(entry.finishedAt);
              const dur = start != null && finish != null ? formatDuration((finish - start) / 1000) : null;
              return (
                <div
                  key={entry.id}
                  className="rounded-md bg-slate-950/70 border border-slate-800/80 p-3 flex flex-wrap items-start justify-between gap-2 text-xs"
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-slate-100">{scanTypeLabel(entry.scanType, en)}</span>
                      {entry.target && (
                        <span
                          className="font-mono text-[11px] text-slate-400 truncate max-w-[320px]"
                          title={entry.target}
                        >
                          {entry.target}
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-slate-400">{entry.message || "-"}</p>
                    <p className="text-[10.5px] text-slate-500 font-mono tabular-nums">
                      {entry.startedAt}
                      {dur ? ` | ${dur}` : ""}
                      {entry.exitCode != null ? ` | exit=${entry.exitCode}` : ""}
                    </p>
                  </div>
                  <span className={`px-2 py-0.5 rounded text-[10.5px] font-semibold border shrink-0 ${meta.cls}`}>
                    {meta.label}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
