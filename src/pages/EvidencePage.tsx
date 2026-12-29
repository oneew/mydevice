import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  BellRing,
  Briefcase,
  Calendar,
  CheckCircle2,
  Clock,
  Download,
  EyeOff,
  FileCheck2,
  FileSpreadsheet,
  FileText,
  FolderOpen,
  GitCompare,
  History,
  Loader2,
  Lock,
  Plus,
  Radar,
  RefreshCw,
  Search,
  Shield,
  ShieldCheck,
  Trash2,
  Usb,
  X,
} from "lucide-react";
import { api } from "../api";
import type {
  AppLanguage,
  AuditLogReport,
  BaselineDiffReport,
  BaselineSummary,
  EvidencePackResult,
  EvidencePackSummary,
  WorkbenchTab,
} from "../types";
import { formatBytes } from "../utils/format";
import {
  clearActiveCase,
  hasActiveCase,
  loadActiveCase,
  saveActiveCase,
  type ActiveCaseContext,
} from "../utils/caseContext";
import { AlertsPanel } from "./workbench/AlertsPanel";
import { FolderPanel } from "./workbench/FolderPanel";
import { HardeningPanel } from "./workbench/HardeningPanel";
import { IocPanel } from "./workbench/IocPanel";
import { ReportsPanel } from "./workbench/ReportsPanel";
import { UsbPanel } from "./workbench/UsbPanel";

interface EvidencePageProps {
  language?: AppLanguage;
  initialTab?: WorkbenchTab;
  onToast: (type: "success" | "error" | "info", text: string) => void;
}

const CATEGORY_LABELS: Record<string, { id: string; en: string }> = {
  startup: { id: "Startup", en: "Startup" },
  scheduledTasks: { id: "Scheduled Tasks", en: "Scheduled Tasks" },
  hosts: { id: "File Hosts", en: "Hosts File" },
  listeningPorts: { id: "Port Mendengarkan", en: "Listening Ports" },
  firewallRules: { id: "Aturan Firewall SandiDesk", en: "SandiDesk Firewall Rules" },
  installedApps: { id: "Aplikasi Terpasang", en: "Installed Apps" },
  privacyTweaks: { id: "Tweak Privasi", en: "Privacy Tweaks" },
  powerPlan: { id: "Power Plan", en: "Power Plan" },
  securityChecks: { id: "Pemeriksaan Audit Keamanan", en: "Security Audit Checks" },
};

const REDACT_LABELS: { key: "hostname" | "username" | "serial" | "ipMac"; id: string; en: string }[] = [
  { key: "hostname", id: "Hostname", en: "Hostname" },
  { key: "username", id: "Username", en: "Username" },
  { key: "serial", id: "Nomor seri perangkat", en: "Device serial number" },
  { key: "ipMac", id: "Alamat IP / MAC", en: "IP / MAC addresses" },
];

const INPUT_CLS =
  "w-full rounded-lg bg-slate-950/70 border border-slate-800 px-3 py-2 text-xs text-slate-100 placeholder:text-slate-600 focus:outline-none focus:border-cyan-500";
const BTN_SECONDARY =
  "flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 disabled:opacity-50 border border-slate-700 text-xs font-medium text-slate-200 cursor-pointer transition";
const BTN_PRIMARY =
  "flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-cyan-600 hover:bg-cyan-500 disabled:opacity-50 text-xs font-semibold text-white cursor-pointer transition";

function errText(e: unknown): string {
  if (typeof e === "string") return e;
  if (e instanceof Error) return e.message;
  return String(e);
}

function categoryLabel(key: string, en: boolean): string {
  const entry = CATEGORY_LABELS[key];
  if (!entry) return key;
  return en ? entry.en : entry.id;
}

function truncateMiddle(value: string, head = 12, tail = 8): string {
  if (value.length <= head + tail + 3) return value;
  return `${value.slice(0, head)}…${value.slice(value.length - tail)}`;
}

function resultBadgeClass(result: string): string {
  const r = result.toLowerCase();
  if (r === "ok") return "bg-emerald-500/15 border-emerald-500/30 text-emerald-300";
  if (r.startsWith("error")) return "bg-rose-500/15 border-rose-500/30 text-rose-300";
  if (r === "partial" || r === "failed") return "bg-amber-500/15 border-amber-500/30 text-amber-300";
  return "bg-slate-800 border-slate-700 text-slate-300";
}

export const EvidencePage: React.FC<EvidencePageProps> = ({
  language = "id",
  initialTab = "evidence",
  onToast,
}) => {
  const en = language === "en";
  const [tab, setTab] = useState<WorkbenchTab>(initialTab);

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  const openPath = useCallback(
    async (path: string) => {
      try {
        await api.openInExplorer(path);
      } catch (e) {
        onToast("error", errText(e));
      }
    },
    [onToast]
  );

  // -------------------------------------------------------------------------
  // F1 — Evidence Pack
  // -------------------------------------------------------------------------
  const [packs, setPacks] = useState<EvidencePackSummary[]>([]);
  const [packsLoading, setPacksLoading] = useState(false);
  const [activeCase, setActiveCase] = useState<ActiveCaseContext>(() => loadActiveCase());
  const caseRef = activeCase.caseRef;
  const examiner = activeCase.examiner;
  const organization = activeCase.organization;
  const updateActiveCase = useCallback((patch: Partial<ActiveCaseContext>) => {
    setActiveCase((prev) => saveActiveCase({ ...prev, ...patch }));
  }, []);
  const handleClearActiveCase = useCallback(() => {
    setActiveCase(clearActiveCase());
  }, []);
  const [notes, setNotes] = useState("");
  const [redact, setRedact] = useState({
    hostname: true,
    username: true,
    serial: true,
    ipMac: true,
  });
  const [generating, setGenerating] = useState(false);
  const [lastPack, setLastPack] = useState<EvidencePackResult | null>(null);

  const loadPacks = useCallback(async () => {
    setPacksLoading(true);
    try {
      setPacks(await api.listEvidencePacks());
    } catch (e) {
      onToast(
        "error",
        `${en ? "Failed to read evidence packs" : "Gagal membaca daftar paket bukti"}: ${errText(e)}`
      );
    } finally {
      setPacksLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [en, onToast]);

  useEffect(() => {
    if (tab === "evidence") void loadPacks();
  }, [tab, loadPacks]);

  const handleGeneratePack = async () => {
    if (generating) return;
    setGenerating(true);
    try {
      const result = await api.generateEvidencePack({
        caseRef,
        examiner,
        organization,
        notes,
        redact,
      });
      setLastPack(result);
      onToast(
        "success",
        en
          ? `Evidence pack ${result.packId} created (${formatBytes(result.totalBytes)}).`
          : `Paket bukti ${result.packId} dibuat (${formatBytes(result.totalBytes)}).`
      );
      await loadPacks();
    } catch (e) {
      onToast(
        "error",
        `${en ? "Failed to generate evidence pack" : "Gagal membuat paket bukti"}: ${errText(e)}`
      );
    } finally {
      setGenerating(false);
    }
  };

  // -------------------------------------------------------------------------
  // F2 — Baseline & Drift
  // -------------------------------------------------------------------------
  const [baselines, setBaselines] = useState<BaselineSummary[]>([]);
  const [baselinesLoading, setBaselinesLoading] = useState(false);
  const [label, setLabel] = useState("");
  const [creatingBaseline, setCreatingBaseline] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [baseId, setBaseId] = useState("");
  const [targetId, setTargetId] = useState("current");
  const [diffReport, setDiffReport] = useState<BaselineDiffReport | null>(null);
  const [diffLoading, setDiffLoading] = useState(false);
  const [exportingDiff, setExportingDiff] = useState<string | null>(null);

  const loadBaselines = useCallback(async () => {
    setBaselinesLoading(true);
    try {
      setBaselines(await api.listBaselines());
    } catch (e) {
      onToast(
        "error",
        `${en ? "Failed to read baselines" : "Gagal membaca daftar baseline"}: ${errText(e)}`
      );
    } finally {
      setBaselinesLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [en, onToast]);

  useEffect(() => {
    if (tab === "baseline") void loadBaselines();
  }, [tab, loadBaselines]);

  const handleCreateBaseline = async () => {
    if (creatingBaseline) return;
    setCreatingBaseline(true);
    try {
      const summary = await api.createBaseline(label);
      const hasFailed = summary.failedCategories.length > 0;
      onToast(
        hasFailed ? "info" : "success",
        hasFailed
          ? en
            ? `Baseline ${summary.id} saved with ${summary.failedCategories.length} skipped category(ies).`
            : `Baseline ${summary.id} tersimpan dengan ${summary.failedCategories.length} kategori dilewati.`
          : en
          ? `Baseline ${summary.id} saved.`
          : `Baseline ${summary.id} tersimpan.`
      );
      setLabel("");
      setBaseId(summary.id);
      setTargetId("current");
      setDiffReport(null);
      await loadBaselines();
    } catch (e) {
      onToast(
        "error",
        `${en ? "Failed to create baseline" : "Gagal membuat baseline"}: ${errText(e)}`
      );
    } finally {
      setCreatingBaseline(false);
    }
  };

  const handleDeleteBaseline = async (id: string) => {
    const ok = window.confirm(
      en
        ? `Delete baseline ${id}? The snapshot file will be removed.`
        : `Hapus baseline ${id}? File snapshot akan dihapus.`
    );
    if (!ok) return;
    setDeletingId(id);
    try {
      await api.deleteBaseline(id);
      onToast("success", en ? `Baseline ${id} deleted.` : `Baseline ${id} dihapus.`);
      if (diffReport && (diffReport.baselineId === id || diffReport.targetId === id)) {
        setDiffReport(null);
      }
      if (baseId === id) setBaseId("");
      if (targetId === id) setTargetId("current");
      await loadBaselines();
    } catch (e) {
      onToast(
        "error",
        `${en ? "Failed to delete baseline" : "Gagal menghapus baseline"}: ${errText(e)}`
      );
    } finally {
      setDeletingId(null);
    }
  };

  const runDiff = useCallback(
    async (base: string, target: string) => {
      if (diffLoading) return;
      if (!base) {
        onToast("info", en ? "Choose a reference baseline first." : "Pilih baseline acuan terlebih dahulu.");
        return;
      }
      if (target === base) {
        onToast(
          "error",
          en
            ? "Reference and comparison baselines must be different."
            : "Baseline acuan dan pembanding harus berbeda."
        );
        return;
      }
      setDiffLoading(true);
      try {
        const report = await api.diffBaseline(base, target === "current" ? null : target);
        setDiffReport(report);
        setBaseId(base);
        setTargetId(target);
        onToast(
          report.hasDrift ? "info" : "success",
          report.hasDrift
            ? en
              ? `Drift detected: +${report.totalAdded} / -${report.totalRemoved} / ~${report.totalChanged}.`
              : `Drift terdeteksi: +${report.totalAdded} / -${report.totalRemoved} / ~${report.totalChanged}.`
            : en
            ? "No drift detected between snapshots."
            : "Tidak ada drift antara kedua snapshot."
        );
      } catch (e) {
        onToast(
          "error",
          `${en ? "Failed to compare baseline" : "Gagal membandingkan baseline"}: ${errText(e)}`
        );
      } finally {
        setDiffLoading(false);
      }
      // eslint-disable-next-line react-hooks/exhaustive-deps
    },
    [diffLoading, en, onToast]
  );

  const handleExportDiff = async (format: "html" | "json") => {
    if (!diffReport || exportingDiff) return;
    setExportingDiff(format);
    try {
      const path = await api.exportBaselineDiff(
        diffReport.baselineId,
        diffReport.comparedToCurrent ? null : diffReport.targetId,
        format
      );
      onToast(
        "success",
        en ? `Drift report exported: ${path}` : `Laporan drift diekspor: ${path}`
      );
      void openPath(path);
    } catch (e) {
      onToast(
        "error",
        `${en ? "Failed to export drift report" : "Gagal mengekspor laporan drift"}: ${errText(e)}`
      );
    } finally {
      setExportingDiff(null);
    }
  };

  const diffCategories = useMemo(() => {
    if (!diffReport) return [];
    return diffReport.categories.filter(
      (c) => c.skipped || c.added.length > 0 || c.removed.length > 0 || c.changed.length > 0
    );
  }, [diffReport]);

  const unchangedCategories = useMemo(() => {
    if (!diffReport) return 0;
    return diffReport.categories.length - diffCategories.length;
  }, [diffReport, diffCategories]);

  // -------------------------------------------------------------------------
  // F3 — Audit Trail
  // -------------------------------------------------------------------------
  const [auditReport, setAuditReport] = useState<AuditLogReport | null>(null);
  const [auditLoading, setAuditLoading] = useState(false);
  const [auditMonth, setAuditMonth] = useState("");
  const [auditAction, setAuditAction] = useState("");
  const [auditLimit, setAuditLimit] = useState(500);
  const [auditSearchDraft, setAuditSearchDraft] = useState("");
  const [auditSearch, setAuditSearch] = useState("");
  const [auditNonce, setAuditNonce] = useState(0);
  const [exportingAudit, setExportingAudit] = useState<string | null>(null);

  useEffect(() => {
    if (tab !== "audit") return;
    let cancelled = false;
    setAuditLoading(true);
    api
      .getAuditTrail({
        month: auditMonth || undefined,
        action: auditAction || undefined,
        search: auditSearch || undefined,
        limit: auditLimit,
      })
      .then((report) => {
        if (!cancelled) setAuditReport(report);
      })
      .catch((e) => {
        if (!cancelled) {
          onToast(
            "error",
            `${en ? "Failed to load audit trail" : "Gagal memuat audit trail"}: ${errText(e)}`
          );
        }
      })
      .finally(() => {
        if (!cancelled) setAuditLoading(false);
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab, auditMonth, auditAction, auditSearch, auditLimit, auditNonce, en]);

  const auditMonths = useMemo(() => {
    const set = new Set<string>();
    if (auditReport?.selectedMonth) set.add(auditReport.selectedMonth);
    for (const m of auditReport?.availableMonths ?? []) set.add(m);
    return Array.from(set).sort().reverse();
  }, [auditReport]);

  const effectiveAuditMonth = auditMonth || auditReport?.selectedMonth || "";

  const applyAuditSearch = () => {
    setAuditSearch(auditSearchDraft.trim());
  };

  const handleExportAudit = async (format: "csv" | "json") => {
    if (exportingAudit) return;
    setExportingAudit(format);
    try {
      const path = await api.exportAuditTrail(
        {
          month: effectiveAuditMonth || undefined,
          search: auditSearch || undefined,
          action: auditAction || undefined,
        },
        format
      );
      onToast(
        "success",
        en ? `Audit trail exported: ${path}` : `Audit trail diekspor: ${path}`
      );
      void openPath(path);
    } catch (e) {
      onToast(
        "error",
        `${en ? "Failed to export audit trail" : "Gagal mengekspor audit trail"}: ${errText(e)}`
      );
    } finally {
      setExportingAudit(null);
    }
  };

  // -------------------------------------------------------------------------
  // Render helpers
  // -------------------------------------------------------------------------

  const renderEvidence = () => (
    <div className="space-y-4">
      <div className="surface-card p-4 flex items-start gap-3">
        <Lock className="w-4 h-4 text-cyan-400 shrink-0 mt-0.5" />
        <div className="text-[11.5px] text-slate-400 leading-relaxed">
          <p className="text-xs font-semibold text-slate-100">
            {en ? "Offline evidence pack" : "Paket bukti offline"}
          </p>
          <p>
            {en
              ? "Data is collected locally and written to %LOCALAPPDATA%\\SandiDesk\\evidence\\EP-YYYYMMDD-HHMMSS\\ as report.html, data.json, manifest.json, and manifest.sha256. Nothing is uploaded."
              : "Data dikumpulkan lokal lalu ditulis ke %LOCALAPPDATA%\\SandiDesk\\evidence\\EP-YYYYMMDD-HHMMSS\\ berisi report.html, data.json, manifest.json, dan manifest.sha256. Tidak ada yang diunggah."}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-5 gap-4">
        <div className="lg:col-span-3 surface-card p-4 space-y-3.5">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-100">
            <FileText className="w-4 h-4 text-cyan-400" />
            {en ? "Examination Metadata" : "Metadata Pemeriksaan"}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="text-[11px] font-semibold text-slate-300 block">
                {en ? "Case Reference" : "Referensi Kasus"}
              </label>
              <input
                type="text"
                value={caseRef}
                onChange={(e) => updateActiveCase({ caseRef: e.target.value })}
                placeholder={en ? "e.g. CASE-2026-014" : "mis. KASUS-2026-014"}
                className={INPUT_CLS}
              />
            </div>
            <div className="space-y-1">
              <label className="text-[11px] font-semibold text-slate-300 block">
                {en ? "Examiner" : "Pemeriksa"}
              </label>
              <input
                type="text"
                value={examiner}
                onChange={(e) => updateActiveCase({ examiner: e.target.value })}
                placeholder={en ? "Examiner name" : "Nama pemeriksa"}
                className={INPUT_CLS}
              />
            </div>
          </div>
          <div className="space-y-1">
            <label className="text-[11px] font-semibold text-slate-300 block">
              {en ? "Organization / Unit" : "Instansi / Unit"}
            </label>
            <input
              type="text"
              value={organization}
              onChange={(e) => updateActiveCase({ organization: e.target.value })}
              placeholder={en ? "Organization or team" : "Instansi atau tim"}
              className={INPUT_CLS}
            />
          </div>
          <div className="space-y-1">
            <label className="text-[11px] font-semibold text-slate-300 block">
              {en ? "Examiner Notes" : "Catatan Pemeriksa"}
            </label>
            <textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              rows={3}
              placeholder={
                en
                  ? "Short context for this examination (scope, trigger, findings summary)..."
                  : "Konteks singkat pemeriksaan (lingkup, pemicu, ringkasan temuan)..."
              }
              className={`${INPUT_CLS} resize-y`}
            />
          </div>

          <div className="space-y-2">
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-100">
              <EyeOff className="w-3.5 h-3.5 text-cyan-400" />
              {en ? "Redaction before writing" : "Redaksi sebelum ditulis"}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {REDACT_LABELS.map((item) => (
                <label
                  key={item.key}
                  className="flex items-center gap-2.5 rounded-lg bg-slate-950/60 border border-slate-800 px-3 py-2 text-xs text-slate-200 cursor-pointer"
                >
                  <input
                    type="checkbox"
                    checked={redact[item.key]}
                    onChange={(e) =>
                      setRedact((prev) => ({ ...prev, [item.key]: e.target.checked }))
                    }
                    className="accent-cyan-500 w-3.5 h-3.5"
                  />
                  <span>{en ? item.en : item.id}</span>
                </label>
              ))}
            </div>
            <p className="text-[11px] text-slate-500">
              {en
                ? "Redaction is applied to report.html and data.json before files are written to disk."
                : "Redaksi diterapkan ke report.html dan data.json sebelum file ditulis ke disk."}
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <span className="text-[11px] text-slate-500">
              {en
                ? "Snapshot, hardware, security audit, startup, tasks, network, hosts, apps, privacy & power."
                : "Snapshot, hardware, audit keamanan, startup, task, jaringan, hosts, aplikasi, privasi & power."}
            </span>
            <button
              type="button"
              onClick={handleGeneratePack}
              disabled={generating}
              className={BTN_PRIMARY}
            >
              {generating ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <FileCheck2 className="w-3.5 h-3.5" />
              )}
              {generating
                ? en
                  ? "Collecting & Writing..."
                  : "Mengumpulkan & Menulis..."
                : en
                ? "Generate Evidence Pack"
                : "Buat Paket Bukti"}
            </button>
          </div>
        </div>

        <div className="lg:col-span-2 space-y-3">
          <div className="surface-card p-4 space-y-2.5">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-100">
              <CheckCircle2 className="w-4 h-4 text-emerald-400" />
              {en ? "Latest Generated Pack" : "Paket Terakhir Dibuat"}
            </div>
            {lastPack ? (
              <div className="space-y-2.5 text-xs">
                <div className="rounded-lg bg-slate-950/70 border border-slate-800 p-3 space-y-1">
                  <div className="font-mono text-[12px] font-bold text-slate-100">
                    {lastPack.packId}
                  </div>
                  <div className="text-[11px] text-slate-400">
                    {formatBytes(lastPack.totalBytes)} ·{" "}
                    {lastPack.redactedFields.length > 0
                      ? `${en ? "redacted" : "redaksi"}: ${lastPack.redactedFields.join(", ")}`
                      : en
                      ? "no redaction"
                      : "tanpa redaksi"}
                  </div>
                </div>
                <div className="space-y-1">
                  <div className="text-[10.5px] uppercase tracking-wide text-slate-500 font-semibold">
                    SHA-256 manifest.json
                  </div>
                  <div className="font-mono text-[10.5px] text-slate-300 break-all bg-slate-950/70 border border-slate-800 rounded-lg px-2.5 py-2">
                    {lastPack.manifestSha256}
                  </div>
                </div>
                {lastPack.warnings.length > 0 && (
                  <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-2.5 text-[11px] text-amber-200 space-y-1">
                    <div className="flex items-center gap-1.5 font-semibold">
                      <AlertTriangle className="w-3.5 h-3.5" />
                      {en ? "Collection warnings" : "Peringatan pengumpulan"}
                    </div>
                    <ul className="list-disc pl-4 space-y-0.5">
                      {lastPack.warnings.map((w, i) => (
                        <li key={i}>{w}</li>
                      ))}
                    </ul>
                  </div>
                )}
                <div className="flex flex-wrap gap-2">
                  <button type="button" onClick={() => openPath(lastPack.directory)} className={BTN_SECONDARY}>
                    <FolderOpen className="w-3.5 h-3.5" />
                    {en ? "Open Folder" : "Buka Folder"}
                  </button>
                  <button type="button" onClick={() => openPath(lastPack.reportPath)} className={BTN_SECONDARY}>
                    <FileText className="w-3.5 h-3.5" />
                    report.html
                  </button>
                  <button type="button" onClick={() => openPath(lastPack.dataPath)} className={BTN_SECONDARY}>
                    <FileText className="w-3.5 h-3.5" />
                    data.json
                  </button>
                </div>
              </div>
            ) : (
              <p className="text-[11.5px] text-slate-400 leading-relaxed">
                {en
                  ? "No pack generated in this session yet. Configure metadata and redaction, then click Generate Evidence Pack."
                  : "Belum ada paket yang dibuat pada sesi ini. Isi metadata dan redaksi, lalu klik Buat Paket Bukti."}
              </p>
            )}
          </div>

          <div className="surface-card p-4 space-y-1.5 text-[11px] text-slate-400 leading-relaxed">
            <div className="text-xs font-semibold text-slate-100 flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-cyan-400" />
              {en ? "Integrity manifest" : "Manifest integritas"}
            </div>
            <p>
              {en
                ? "manifest.json stores size and SHA-256 for report.html and data.json. manifest.sha256 stores the SHA-256 of manifest.json for separate verification."
                : "manifest.json mencatat ukuran dan SHA-256 untuk report.html dan data.json. manifest.sha256 menyimpan SHA-256 dari manifest.json untuk verifikasi terpisah."}
            </p>
          </div>
        </div>
      </div>

      <div className="surface-card p-4 space-y-3">
        <div className="flex items-start justify-between gap-2">
          <div>
            <div className="text-sm font-semibold text-slate-100">
              {en ? "Stored Evidence Packs" : "Paket Bukti Tersimpan"}{" "}
              <span className="text-slate-500 font-semibold">({packs.length})</span>
            </div>
            <p className="text-[11px] text-slate-500 mt-0.5 font-mono break-all">
              %LOCALAPPDATA%\SandiDesk\evidence\
            </p>
          </div>
          <button
            type="button"
            onClick={() => void loadPacks()}
            disabled={packsLoading}
            className={BTN_SECONDARY}
          >
            <RefreshCw className={`w-3.5 h-3.5 ${packsLoading ? "animate-spin" : ""}`} />
            {en ? "Refresh" : "Muat Ulang"}
          </button>
        </div>
        {packs.length === 0 ? (
          <div className="text-xs text-slate-500 py-4 text-center rounded-lg bg-slate-950/50 border border-slate-800">
            {packsLoading
              ? en
                ? "Reading evidence packs..."
                : "Membaca paket bukti..."
              : en
              ? "No evidence packs saved yet."
              : "Belum ada paket bukti tersimpan."}
          </div>
        ) : (
          <div className="space-y-2">
            {packs.map((pack) => (
              <div
                key={pack.packId}
                className="rounded-lg bg-slate-950/60 border border-slate-800 px-3.5 py-3 flex flex-wrap items-center justify-between gap-3 text-xs"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono font-bold text-slate-100">{pack.packId}</span>
                    <span className="text-[10.5px] text-slate-500">{pack.generatedAt}</span>
                  </div>
                  <div className="text-[11px] text-slate-400">
                    {pack.caseRef && (
                      <span className="mr-2">
                        {en ? "Case" : "Kasus"}:{" "}
                        <span className="text-slate-200">{pack.caseRef}</span>
                      </span>
                    )}
                    {pack.examiner && (
                      <span className="mr-2">
                        {en ? "Examiner" : "Pemeriksa"}:{" "}
                        <span className="text-slate-200">{pack.examiner}</span>
                      </span>
                    )}
                    {pack.organization && <span>{pack.organization}</span>}
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5 text-[10.5px]">
                    <span className="px-1.5 py-0.5 rounded bg-slate-900 border border-slate-800 text-slate-400">
                      {formatBytes(pack.sizeBytes)}
                    </span>
                    {pack.redactedFields.length > 0 ? (
                      pack.redactedFields.map((f) => (
                        <span
                          key={f}
                          className="px-1.5 py-0.5 rounded bg-blue-500/10 border border-blue-500/25 text-blue-300"
                        >
                          {f}
                        </span>
                      ))
                    ) : (
                      <span className="px-1.5 py-0.5 rounded bg-amber-500/10 border border-amber-500/25 text-amber-300">
                        {en ? "no redaction" : "tanpa redaksi"}
                      </span>
                    )}
                    <span
                      className="font-mono text-slate-500"
                      title={pack.manifestSha256}
                    >
                      sha256: {truncateMiddle(pack.manifestSha256)}
                    </span>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => openPath(pack.directory)}
                    className={BTN_SECONDARY}
                  >
                    <FolderOpen className="w-3.5 h-3.5" />
                    {en ? "Open Folder" : "Buka Folder"}
                  </button>
                  <button
                    type="button"
                    onClick={() => openPath(`${pack.directory}\\report.html`)}
                    className={BTN_SECONDARY}
                  >
                    <FileText className="w-3.5 h-3.5" />
                    report.html
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );

  const renderBaseline = () => (
    <div className="space-y-4">
      <div className="surface-card p-4 space-y-3">
        <div className="flex items-start gap-2.5">
          <GitCompare className="w-4 h-4 text-cyan-400 shrink-0 mt-0.5" />
          <div className="text-[11.5px] text-slate-400 leading-relaxed">
            <p className="text-xs font-semibold text-slate-100">
              {en ? "Baseline snapshot & drift detection" : "Snapshot baseline & deteksi drift"}
            </p>
            <p>
              {en
                ? "Captures startup, scheduled tasks, hosts, listening ports, SandiDesk firewall rules, installed apps, privacy tweaks, power plan, and security audit checks into %LOCALAPPDATA%\\SandiDesk\\baselines\\. Categories that fail to collect are skipped, not treated as drift."
                : "Mengambil startup, scheduled tasks, file hosts, port mendengarkan, aturan firewall SandiDesk, aplikasi terpasang, tweak privasi, power plan, dan pemeriksaan audit keamanan ke %LOCALAPPDATA%\\SandiDesk\\baselines\\. Kategori yang gagal dikumpulkan dilewati, bukan dianggap drift."}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="text"
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            maxLength={120}
            placeholder={en ? "Optional label, e.g. Before patch / Baseline Jan" : "Label opsional, mis. Sebelum patch / Baseline Jan"}
            className={`${INPUT_CLS} flex-1 min-w-[220px]`}
          />
          <button
            type="button"
            onClick={handleCreateBaseline}
            disabled={creatingBaseline}
            className={BTN_PRIMARY}
          >
            {creatingBaseline ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Plus className="w-3.5 h-3.5" />
            )}
            {creatingBaseline
              ? en
                ? "Collecting Snapshot..."
                : "Mengambil Snapshot..."
              : en
              ? "Create Baseline Snapshot"
              : "Ambil Snapshot Baseline"}
          </button>
          <button
            type="button"
            onClick={() => void loadBaselines()}
            disabled={baselinesLoading}
            className={BTN_SECONDARY}
          >
            <RefreshCw className={`w-3.5 h-3.5 ${baselinesLoading ? "animate-spin" : ""}`} />
            {en ? "Refresh" : "Muat Ulang"}
          </button>
        </div>
      </div>

      <div className="surface-card p-4 space-y-3">
        <div className="flex items-start justify-between gap-2">
          <div>
            <div className="text-sm font-semibold text-slate-100">
              {en ? "Saved Baselines" : "Baseline Tersimpan"}{" "}
              <span className="text-slate-500 font-semibold">({baselines.length})</span>
            </div>
            <p className="text-[11px] text-slate-500 mt-0.5">
              {en
                ? "Pick a baseline as reference, then compare it against the current live state or another saved baseline."
                : "Pilih baseline sebagai acuan, lalu bandingkan dengan kondisi sistem saat ini atau baseline tersimpan lain."}
            </p>
          </div>
        </div>

        {baselines.length === 0 ? (
          <div className="text-xs text-slate-500 py-5 text-center rounded-lg bg-slate-950/50 border border-slate-800">
            {baselinesLoading
              ? en
                ? "Reading baselines..."
                : "Membaca baseline..."
              : en
              ? "No baselines saved yet. Create one before making changes to a workstation."
              : "Belum ada baseline tersimpan. Buat baseline sebelum melakukan perubahan pada workstation."}
          </div>
        ) : (
          <div className="space-y-2">
            {baselines.map((b) => {
              const selected = baseId === b.id;
              const counts = b.counts;
              return (
                <div
                  key={b.id}
                  className={`rounded-lg border px-3.5 py-3 space-y-2 transition ${
                    selected
                      ? "bg-cyan-500/5 border-cyan-600/50"
                      : "bg-slate-950/60 border-slate-800"
                  }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-semibold text-slate-100">
                          {b.label || (en ? "(no label)" : "(tanpa label)")}
                        </span>
                        <span className="font-mono text-[11px] text-slate-400">{b.id}</span>
                        {selected && (
                          <span className="px-1.5 py-0.5 rounded bg-cyan-500/15 border border-cyan-500/30 text-cyan-300 text-[10px] font-bold">
                            {en ? "REFERENCE" : "ACUAN"}
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-slate-400 flex flex-wrap items-center gap-x-3 gap-y-1">
                        <span className="flex items-center gap-1">
                          <Clock className="w-3 h-3" />
                          {b.createdAt}
                        </span>
                        <span>{b.hostname || "—"}</span>
                        <span>v{b.appVersion}</span>
                        <span>{formatBytes(b.sizeBytes)}</span>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => void runDiff(b.id, targetId === b.id ? "current" : targetId)}
                        disabled={diffLoading}
                        className={BTN_PRIMARY}
                      >
                        {diffLoading && baseId === b.id ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <GitCompare className="w-3.5 h-3.5" />
                        )}
                        {en ? "Compare" : "Bandingkan"}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteBaseline(b.id)}
                        disabled={deletingId === b.id}
                        className="flex items-center gap-1.5 px-2.5 py-2 rounded-lg bg-slate-900 hover:bg-rose-950/60 border border-slate-700 hover:border-rose-700 disabled:opacity-50 text-xs text-slate-300 hover:text-rose-300 cursor-pointer transition"
                        title={en ? "Delete baseline" : "Hapus baseline"}
                      >
                        {deletingId === b.id ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Trash2 className="w-3.5 h-3.5" />
                        )}
                      </button>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5 text-[10.5px]">
                    <span className="px-1.5 py-0.5 rounded bg-slate-900 border border-slate-800 text-slate-300">
                      Startup {counts.startup}
                    </span>
                    <span className="px-1.5 py-0.5 rounded bg-slate-900 border border-slate-800 text-slate-300">
                      Tasks {counts.scheduledTasks}
                    </span>
                    <span className="px-1.5 py-0.5 rounded bg-slate-900 border border-slate-800 text-slate-300">
                      Hosts {counts.hostsEntries}
                    </span>
                    <span className="px-1.5 py-0.5 rounded bg-slate-900 border border-slate-800 text-slate-300">
                      Ports {counts.listeningPorts}
                    </span>
                    <span className="px-1.5 py-0.5 rounded bg-slate-900 border border-slate-800 text-slate-300">
                      Firewall {counts.firewallRules}
                    </span>
                    <span className="px-1.5 py-0.5 rounded bg-slate-900 border border-slate-800 text-slate-300">
                      Apps {counts.installedApps}
                    </span>
                    <span className="px-1.5 py-0.5 rounded bg-slate-900 border border-slate-800 text-slate-300">
                      Privacy {counts.privacyTweaks}
                    </span>
                    <span className="px-1.5 py-0.5 rounded bg-slate-900 border border-slate-800 text-slate-300">
                      Checks {counts.securityChecks}
                    </span>
                    {b.failedCategories.length > 0 && (
                      <span
                        className="px-1.5 py-0.5 rounded bg-amber-500/15 border border-amber-500/30 text-amber-300"
                        title={b.warnings.join("\n")}
                      >
                        {en ? "skipped" : "dilewati"}: {b.failedCategories.join(", ")}
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {diffReport && (
        <div className="surface-card p-4 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-100">
                <GitCompare className="w-4 h-4 text-cyan-400" />
                {en ? "Baseline Drift Report" : "Laporan Drift Baseline"}
              </div>
              <div className="text-[11px] text-slate-400 mt-1 flex flex-wrap gap-x-3 gap-y-1">
                <span>
                  {en ? "Reference" : "Acuan"}:{" "}
                  <span className="font-mono text-slate-200">
                    {diffReport.baselineLabel
                      ? `${diffReport.baselineLabel} (${diffReport.baselineId})`
                      : diffReport.baselineId}
                  </span>
                </span>
                <span>
                  {en ? "Compared with" : "Pembanding"}:{" "}
                  <span className="text-slate-200">{diffReport.targetLabel}</span>
                </span>
                <span>{en ? "Generated" : "Dibuat"}: {diffReport.generatedAt}</span>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={diffReport.comparedToCurrent ? "current" : diffReport.targetId}
                onChange={(e) => void runDiff(diffReport.baselineId, e.target.value)}
                disabled={diffLoading}
                className="rounded-lg bg-slate-950/70 border border-slate-700 px-2.5 py-2 text-xs text-slate-100 focus:outline-none"
              >
                <option value="current">{en ? "Current live state" : "Kondisi saat ini"}</option>
                {baselines
                  .filter((b) => b.id !== diffReport.baselineId)
                  .map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.label ? `${b.label} (${b.id})` : b.id}
                    </option>
                  ))}
              </select>
              <button
                type="button"
                onClick={() => handleExportDiff("html")}
                disabled={exportingDiff !== null}
                className={BTN_SECONDARY}
              >
                {exportingDiff === "html" ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Download className="w-3.5 h-3.5" />
                )}
                HTML
              </button>
              <button
                type="button"
                onClick={() => handleExportDiff("json")}
                disabled={exportingDiff !== null}
                className={BTN_SECONDARY}
              >
                {exportingDiff === "json" ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Download className="w-3.5 h-3.5" />
                )}
                JSON
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`px-2 py-1 rounded border text-[11px] font-bold font-mono ${
                diffReport.totalAdded > 0
                  ? "bg-emerald-500/15 border-emerald-500/30 text-emerald-300"
                  : "bg-slate-950/70 border-slate-800 text-slate-400"
              }`}
            >
              + {en ? "Added" : "Ditambahkan"}: {diffReport.totalAdded}
            </span>
            <span
              className={`px-2 py-1 rounded border text-[11px] font-bold font-mono ${
                diffReport.totalRemoved > 0
                  ? "bg-rose-500/15 border-rose-500/30 text-rose-300"
                  : "bg-slate-950/70 border-slate-800 text-slate-400"
              }`}
            >
              − {en ? "Removed" : "Dihapus"}: {diffReport.totalRemoved}
            </span>
            <span
              className={`px-2 py-1 rounded border text-[11px] font-bold font-mono ${
                diffReport.totalChanged > 0
                  ? "bg-amber-500/15 border-amber-500/30 text-amber-300"
                  : "bg-slate-950/70 border-slate-800 text-slate-400"
              }`}
            >
              ~ {en ? "Changed" : "Berubah"}: {diffReport.totalChanged}
            </span>
            <span
              className={`px-2 py-1 rounded border text-[11px] font-bold ${
                diffReport.hasDrift
                  ? "bg-amber-500/15 border-amber-500/30 text-amber-300"
                  : "bg-emerald-500/15 border-emerald-500/30 text-emerald-300"
              }`}
            >
              {diffReport.hasDrift
                ? en
                  ? "DRIFT DETECTED"
                  : "ADA DRIFT"
                : en
                ? "NO DRIFT"
                : "TIDAK ADA DRIFT"}
            </span>
            {diffReport.skippedCategories > 0 && (
              <span className="px-2 py-1 rounded border bg-amber-500/10 border-amber-500/30 text-amber-300 text-[11px] font-semibold">
                {en ? "Skipped categories" : "Kategori dilewati"}: {diffReport.skippedCategories}
              </span>
            )}
          </div>

          {diffReport.warnings.length > 0 && (
            <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-[11px] text-amber-200 space-y-1">
              <div className="font-semibold flex items-center gap-1.5">
                <AlertTriangle className="w-3.5 h-3.5" />
                {en ? "Collection warnings" : "Peringatan pengumpulan"}
              </div>
              <ul className="list-disc pl-4 space-y-0.5">
                {diffReport.warnings.map((w, i) => (
                  <li key={i}>{w}</li>
                ))}
              </ul>
            </div>
          )}

          {diffCategories.length === 0 ? (
            <div className="rounded-lg bg-slate-950/60 border border-slate-800 p-5 text-center text-xs text-slate-400">
              {en
                ? "No changes detected across all monitored categories."
                : "Tidak ada perubahan pada seluruh kategori yang dipantau."}
            </div>
          ) : (
            <div className="space-y-3">
              {diffCategories.map((cat) => (
                <div
                  key={cat.key}
                  className="rounded-lg bg-slate-950/60 border border-slate-800 p-3.5 space-y-2.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="text-xs font-semibold text-slate-100">
                      {categoryLabel(cat.key, en)}
                    </div>
                    {cat.skipped ? (
                      <span className="px-1.5 py-0.5 rounded bg-amber-500/15 border border-amber-500/30 text-amber-300 text-[10px] font-bold">
                        {en ? "SKIPPED" : "DILEWATI"}
                      </span>
                    ) : (
                      <div className="flex items-center gap-1.5 text-[10.5px] font-semibold">
                        {cat.added.length > 0 && (
                          <span className="px-1.5 py-0.5 rounded bg-emerald-500/15 border border-emerald-500/30 text-emerald-300">
                            +{cat.added.length}
                          </span>
                        )}
                        {cat.removed.length > 0 && (
                          <span className="px-1.5 py-0.5 rounded bg-rose-500/15 border border-rose-500/30 text-rose-300">
                            −{cat.removed.length}
                          </span>
                        )}
                        {cat.changed.length > 0 && (
                          <span className="px-1.5 py-0.5 rounded bg-amber-500/15 border border-amber-500/30 text-amber-300">
                            ~{cat.changed.length}
                          </span>
                        )}
                      </div>
                    )}
                  </div>

                  {cat.skipped ? (
                    <p className="text-[11px] text-amber-200/80">{cat.note}</p>
                  ) : (
                    <div className="space-y-2">
                      {cat.added.length > 0 && (
                        <div className="space-y-1">
                          <div className="text-[10px] uppercase tracking-wide font-semibold text-emerald-300">
                            {en ? "Added" : "Ditambahkan"}
                          </div>
                          {cat.added.map((it) => (
                            <div
                              key={`a:${it.key}`}
                              className="rounded border border-emerald-500/20 bg-emerald-500/5 px-2.5 py-1.5 text-[11px]"
                            >
                              <div className="text-slate-100">{it.summary}</div>
                              <div className="font-mono text-[10px] text-slate-500 break-all">
                                {it.key}
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                      {cat.removed.length > 0 && (
                        <div className="space-y-1">
                          <div className="text-[10px] uppercase tracking-wide font-semibold text-rose-300">
                            {en ? "Removed" : "Dihapus"}
                          </div>
                          {cat.removed.map((it) => (
                            <div
                              key={`r:${it.key}`}
                              className="rounded border border-rose-500/20 bg-rose-500/5 px-2.5 py-1.5 text-[11px]"
                            >
                              <div className="text-slate-100">{it.summary}</div>
                              <div className="font-mono text-[10px] text-slate-500 break-all">
                                {it.key}
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                      {cat.changed.length > 0 && (
                        <div className="space-y-1">
                          <div className="text-[10px] uppercase tracking-wide font-semibold text-amber-300">
                            {en ? "Changed" : "Berubah"}
                          </div>
                          {cat.changed.map((it) => (
                            <div
                              key={`c:${it.key}`}
                              className="rounded border border-amber-500/20 bg-amber-500/5 px-2.5 py-1.5 text-[11px] space-y-1"
                            >
                              <div className="text-slate-100">{it.summary}</div>
                              <div className="grid grid-cols-1 md:grid-cols-2 gap-1.5">
                                <div className="rounded bg-rose-500/10 border border-rose-500/20 px-2 py-1 font-mono text-[10px] text-rose-200 break-all">
                                  <span className="not-italic font-sans font-semibold text-rose-300/80">
                                    {en ? "before" : "sebelum"}:{" "}
                                  </span>
                                  {it.before || "—"}
                                </div>
                                <div className="rounded bg-emerald-500/10 border border-emerald-500/20 px-2 py-1 font-mono text-[10px] text-emerald-200 break-all">
                                  <span className="font-sans font-semibold text-emerald-300/80">
                                    {en ? "after" : "sesudah"}:{" "}
                                  </span>
                                  {it.after || "—"}
                                </div>
                              </div>
                              <div className="font-mono text-[10px] text-slate-500 break-all">
                                {it.key}
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
          {unchangedCategories > 0 && (
            <p className="text-[11px] text-slate-500">
              {en
                ? `${unchangedCategories} other category(ies) unchanged.`
                : `${unchangedCategories} kategori lain tidak berubah.`}
            </p>
          )}
          {diffReport.skippedCategories > 0 && (
            <p className="text-[11px] text-slate-500">
              {en
                ? "Skipped categories are excluded from drift counting because their data could not be collected."
                : "Kategori yang dilewati tidak dihitung sebagai drift karena datanya gagal dikumpulkan."}
            </p>
          )}
        </div>
      )}
    </div>
  );

  const renderAudit = () => (
    <div className="space-y-4">
      <div className="surface-card p-4 space-y-3">
        <div className="flex items-start gap-2.5">
          <History className="w-4 h-4 text-cyan-400 shrink-0 mt-0.5" />
          <div className="text-[11.5px] text-slate-400 leading-relaxed">
            <p className="text-xs font-semibold text-slate-100">
              {en ? "Local audit trail" : "Audit trail lokal"}
            </p>
            <p>
              {en
                ? "Every system-changing action in SandiDesk is appended as JSON Lines to %LOCALAPPDATA%\\SandiDesk\\audit\\actions-YYYY-MM.jsonl. Secrets and API keys are never recorded."
                : "Setiap aksi SandiDesk yang mengubah sistem dicatat sebagai JSON Lines di %LOCALAPPDATA%\\SandiDesk\\audit\\actions-YYYY-MM.jsonl. Rahasia dan API key tidak pernah dicatat."}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-5 gap-2.5 items-end">
          <div className="space-y-1">
            <label className="text-[10.5px] uppercase tracking-wide font-semibold text-slate-500 block">
              <Calendar className="w-3 h-3 inline mr-1 -mt-0.5" />
              {en ? "Month" : "Bulan"}
            </label>
            <select
              value={auditMonth || auditReport?.selectedMonth || ""}
              onChange={(e) => setAuditMonth(e.target.value)}
              className={INPUT_CLS}
            >
              {auditMonths.length === 0 && (
                <option value={auditReport?.selectedMonth || ""}>
                  {auditReport?.selectedMonth || "—"}
                </option>
              )}
              {auditMonths.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1">
            <label className="text-[10.5px] uppercase tracking-wide font-semibold text-slate-500 block">
              {en ? "Action" : "Aksi"}
            </label>
            <select
              value={auditAction}
              onChange={(e) => setAuditAction(e.target.value)}
              className={INPUT_CLS}
            >
              <option value="">{en ? "All actions" : "Semua aksi"}</option>
              {(auditReport?.actions ?? []).map((a) => (
                <option key={a} value={a}>
                  {a}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1 md:col-span-2">
            <label className="text-[10.5px] uppercase tracking-wide font-semibold text-slate-500 block">
              {en ? "Search target / parameters / result" : "Cari target / parameter / hasil"}
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                value={auditSearchDraft}
                onChange={(e) => setAuditSearchDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") applyAuditSearch();
                }}
                placeholder={en ? "e.g. firewall, browser.exe, error" : "mis. firewall, browser.exe, error"}
                className={INPUT_CLS}
              />
              <button type="button" onClick={applyAuditSearch} className={BTN_SECONDARY}>
                <Search className="w-3.5 h-3.5" />
                {en ? "Search" : "Cari"}
              </button>
            </div>
          </div>
          <div className="space-y-1">
            <label className="text-[10.5px] uppercase tracking-wide font-semibold text-slate-500 block">
              {en ? "Limit" : "Batas"}
            </label>
            <select
              value={auditLimit}
              onChange={(e) => setAuditLimit(Number(e.target.value))}
              className={INPUT_CLS}
            >
              {[200, 500, 1000, 2000].map((n) => (
                <option key={n} value={n}>
                  {n} {en ? "rows" : "baris"}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setAuditNonce((n) => n + 1)}
              disabled={auditLoading}
              className={BTN_SECONDARY}
            >
              <RefreshCw className={`w-3.5 h-3.5 ${auditLoading ? "animate-spin" : ""}`} />
              {en ? "Refresh" : "Muat Ulang"}
            </button>
            <button
              type="button"
              onClick={() => {
                setAuditMonth("");
                setAuditAction("");
                setAuditSearch("");
                setAuditSearchDraft("");
                setAuditLimit(500);
                setAuditNonce((n) => n + 1);
              }}
              className={BTN_SECONDARY}
            >
              {en ? "Reset Filters" : "Reset Filter"}
            </button>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => handleExportAudit("csv")}
              disabled={exportingAudit !== null || auditLoading}
              className={BTN_SECONDARY}
            >
              {exportingAudit === "csv" ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Download className="w-3.5 h-3.5" />
              )}
              {en ? "Export CSV" : "Ekspor CSV"}
            </button>
            <button
              type="button"
              onClick={() => handleExportAudit("json")}
              disabled={exportingAudit !== null || auditLoading}
              className={BTN_SECONDARY}
            >
              {exportingAudit === "json" ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Download className="w-3.5 h-3.5" />
              )}
              {en ? "Export JSON" : "Ekspor JSON"}
            </button>
          </div>
        </div>
      </div>

      {auditReport && (
        <div className="surface-card p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
            <div className="text-slate-400 flex flex-wrap items-center gap-x-3 gap-y-1">
              <span>
                {en ? "Matched" : "Cocok"}:{" "}
                <span className="font-mono text-slate-200">{auditReport.totalMatched}</span>
              </span>
              <span>
                {en ? "Shown" : "Ditampilkan"}:{" "}
                <span className="font-mono text-slate-200">{auditReport.returned}</span>
              </span>
              {auditReport.truncated && (
                <span className="px-1.5 py-0.5 rounded bg-amber-500/15 border border-amber-500/30 text-amber-300 font-semibold">
                  {en
                    ? `Truncated at ${auditReport.returned} of ${auditReport.totalMatched} rows`
                    : `Terpotong di ${auditReport.returned} dari ${auditReport.totalMatched} baris`}
                </span>
              )}
              {auditReport.malformedLines > 0 && (
                <span className="px-1.5 py-0.5 rounded bg-amber-500/15 border border-amber-500/30 text-amber-300 font-semibold">
                  {en ? "Malformed lines" : "Baris rusak"}: {auditReport.malformedLines}
                </span>
              )}
            </div>
            <span className="font-mono text-[10px] text-slate-500 break-all">
              {auditReport.filePath}
            </span>
          </div>

          {auditLoading && !auditReport ? (
            <div className="py-6 flex items-center justify-center gap-2 text-xs text-slate-400">
              <Loader2 className="w-4 h-4 animate-spin" />
              {en ? "Loading audit trail..." : "Memuat audit trail..."}
            </div>
          ) : auditReport.entries.length === 0 ? (
            <div className="rounded-lg bg-slate-950/60 border border-slate-800 p-5 text-center text-xs text-slate-500">
              {en
                ? "No audit entries for the selected month and filters."
                : "Tidak ada entri audit untuk bulan dan filter yang dipilih."}
            </div>
          ) : (
            <div className="overflow-x-auto rounded-lg border border-slate-800">
              <table className="w-full text-left text-[11px]">
                <thead className="bg-slate-950/80 text-[10px] uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="px-3 py-2 font-semibold whitespace-nowrap">
                      {en ? "Time (UTC)" : "Waktu (UTC)"}
                    </th>
                    <th className="px-3 py-2 font-semibold whitespace-nowrap">
                      {en ? "Action" : "Aksi"}
                    </th>
                    <th className="px-3 py-2 font-semibold whitespace-nowrap">
                      {en ? "Target" : "Target"}
                    </th>
                    <th className="px-3 py-2 font-semibold">{en ? "Parameters" : "Parameter"}</th>
                    <th className="px-3 py-2 font-semibold whitespace-nowrap">
                      {en ? "Result" : "Hasil"}
                    </th>
                    <th className="px-3 py-2 font-semibold whitespace-nowrap">
                      {en ? "Context" : "Konteks"}
                    </th>
                    <th className="px-3 py-2 font-semibold whitespace-nowrap">v</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/80">
                  {auditReport.entries.map((entry, idx) => (
                    <tr key={`${entry.ts}:${entry.action}:${idx}`} className="hover:bg-slate-900/50">
                      <td className="px-3 py-2 font-mono text-[10.5px] text-slate-400 whitespace-nowrap">
                        {entry.ts}
                      </td>
                      <td className="px-3 py-2 font-mono text-[11px] text-cyan-300 whitespace-nowrap">
                        {entry.action}
                      </td>
                      <td
                        className="px-3 py-2 font-mono text-[10.5px] text-slate-200 max-w-[220px] truncate"
                        title={entry.target}
                      >
                        {entry.target || "—"}
                      </td>
                      <td
                        className="px-3 py-2 font-mono text-[10.5px] text-slate-400 max-w-[320px] truncate"
                        title={entry.paramsSummary}
                      >
                        {entry.paramsSummary || "—"}
                      </td>
                      <td className="px-3 py-2 whitespace-nowrap">
                        <span
                          className={`inline-block px-1.5 py-0.5 rounded border text-[10px] font-semibold font-mono max-w-[220px] truncate align-middle ${resultBadgeClass(
                            entry.result
                          )}`}
                          title={entry.result}
                        >
                          {entry.result.length > 48
                            ? `${entry.result.slice(0, 48)}…`
                            : entry.result || "—"}
                        </span>
                      </td>
                      <td className="px-3 py-2 whitespace-nowrap">
                        <span
                          className={`inline-block px-1.5 py-0.5 rounded border text-[10px] font-semibold ${
                            entry.elevated
                              ? "bg-amber-500/15 border-amber-500/30 text-amber-300"
                              : "bg-slate-950/70 border-slate-800 text-slate-400"
                          }`}
                        >
                          {entry.elevated ? (en ? "Elevated" : "Admin") : en ? "Standard" : "Standar"}
                        </span>
                      </td>
                      <td className="px-3 py-2 font-mono text-[10px] text-slate-500 whitespace-nowrap">
                        {entry.appVersion}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {!auditReport && auditLoading && (
        <div className="surface-card p-5 flex items-center justify-center gap-2 text-xs text-slate-400">
          <Loader2 className="w-4 h-4 animate-spin" />
          {en ? "Loading audit trail..." : "Memuat audit trail..."}
        </div>
      )}
    </div>
  );

  const tabs: { id: WorkbenchTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
    { id: "evidence", label: en ? "Evidence Pack" : "Paket Bukti", icon: FileCheck2 },
    { id: "baseline", label: en ? "Baseline & Drift" : "Baseline & Perubahan", icon: GitCompare },
    { id: "audit", label: en ? "Audit Trail" : "Jejak Audit", icon: History },
    { id: "hardening", label: en ? "Hardening" : "Pengerasan", icon: Shield },
    { id: "alerts", label: en ? "Alert Rules" : "Aturan Alert", icon: BellRing },
    { id: "ioc", label: en ? "IOC Watchlist" : "Watchlist IOC", icon: Radar },
    { id: "folder", label: en ? "Folder Scan" : "Pindai Folder", icon: FolderOpen },
    { id: "usb", label: en ? "USB History" : "Riwayat USB", icon: Usb },
    { id: "reports", label: en ? "Reports & CSV" : "Laporan & CSV", icon: FileSpreadsheet },
  ];

  return (
    <div className="space-y-5 pb-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold text-slate-50 tracking-tight flex items-center gap-2">
            <FileCheck2 className="w-4 h-4 text-cyan-400" />
            {en ? "Evidence & Baseline" : "Bukti & Baseline"}
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            {en
              ? "Case-ready evidence packs, configuration drift baselines, hardening checks, custom alerts, IOC watchlist, folder integrity snapshots, USB history, and a local audit trail."
              : "Paket bukti siap kasus, baseline perubahan konfigurasi, checklist pengerasan, alert kustom, watchlist IOC, snapshot integritas folder, riwayat USB, dan jejak audit lokal."}
          </p>
        </div>
        <div className="flex flex-wrap rounded-lg bg-slate-900 border border-slate-800 p-0.5 text-xs font-semibold">
          {tabs.map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded transition cursor-pointer ${
                  active
                    ? "bg-slate-800 text-slate-50"
                    : "text-slate-400 hover:text-slate-100"
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {item.label}
              </button>
            );
          })}
        </div>
      </div>

      <div className="surface-card px-4 py-3 flex flex-col lg:flex-row lg:items-center gap-3">
        <div className="flex items-center gap-2 shrink-0 min-w-[140px]">
          <Briefcase className="w-4 h-4 text-cyan-400 shrink-0" />
          <div className="leading-tight">
            <div className="text-xs font-semibold text-slate-100">
              {en ? "Active Case" : "Kasus Aktif"}
            </div>
            <div className="text-[10.5px] text-slate-400">
              {en ? "Auto-filled in packs & reports" : "Otomatis ke paket & laporan"}
            </div>
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 flex-1">
          <input
            type="text"
            value={caseRef}
            onChange={(e) => updateActiveCase({ caseRef: e.target.value })}
            aria-label={en ? "Active case reference" : "Referensi kasus aktif"}
            placeholder={en ? "Case ref (e.g. CASE-2026-014)" : "No. kasus (mis. KASUS-2026-014)"}
            className="w-full px-2.5 py-1.5 rounded-lg bg-slate-950/70 border border-slate-800 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-cyan-500/60"
          />
          <input
            type="text"
            value={examiner}
            onChange={(e) => updateActiveCase({ examiner: e.target.value })}
            aria-label={en ? "Active case examiner" : "Pemeriksa kasus aktif"}
            placeholder={en ? "Examiner name" : "Nama pemeriksa"}
            className="w-full px-2.5 py-1.5 rounded-lg bg-slate-950/70 border border-slate-800 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-cyan-500/60"
          />
          <input
            type="text"
            value={organization}
            onChange={(e) => updateActiveCase({ organization: e.target.value })}
            aria-label={en ? "Active case organization" : "Instansi kasus aktif"}
            placeholder={en ? "Organization / unit" : "Instansi / unit"}
            className="w-full px-2.5 py-1.5 rounded-lg bg-slate-950/70 border border-slate-800 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-cyan-500/60"
          />
        </div>
        {hasActiveCase(activeCase) && (
          <button
            type="button"
            onClick={handleClearActiveCase}
            className="inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-medium text-slate-400 hover:text-slate-100 bg-slate-900 border border-slate-800 hover:border-slate-700 transition cursor-pointer shrink-0"
            title={en ? "Clear active case" : "Kosongkan kasus aktif"}
          >
            <X className="w-3.5 h-3.5" />
            {en ? "Clear" : "Bersihkan"}
          </button>
        )}
      </div>

      {tab === "evidence" && renderEvidence()}
      {tab === "baseline" && renderBaseline()}
      {tab === "audit" && renderAudit()}
      {tab === "hardening" && (
        <HardeningPanel en={en} onToast={onToast} onOpenEvidence={() => setTab("evidence")} />
      )}
      {tab === "alerts" && <AlertsPanel en={en} onToast={onToast} />}
      {tab === "ioc" && <IocPanel en={en} onToast={onToast} />}
      {tab === "folder" && <FolderPanel en={en} onToast={onToast} />}
      {tab === "usb" && <UsbPanel en={en} onToast={onToast} />}
      {tab === "reports" && <ReportsPanel en={en} onToast={onToast} />}
    </div>
  );
};
