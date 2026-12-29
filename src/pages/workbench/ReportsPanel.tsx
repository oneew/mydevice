import React, { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  Briefcase,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  FileText,
  FolderOpen,
  Loader2,
  Network,
  Play,
  RefreshCw,
  Save,
  ShieldAlert,
  Upload,
} from "lucide-react";
import { api } from "../../api";
import type {
  BackupExportResult,
  BackupRestoreResult,
  IncidentReportResult,
  ReportTemplate,
} from "../../types";
import {
  hasActiveCase,
  loadActiveCase,
  onActiveCaseChange,
  type ActiveCaseContext,
} from "../../utils/caseContext";
import { formatBytes } from "../../utils/format";
import { BTN_PRIMARY, BTN_SECONDARY, CARD_CLS, INPUT_CLS, errText } from "./shared";

interface ReportsPanelProps {
  en: boolean;
  onToast: (type: "success" | "error" | "info", text: string) => void;
}

const EMPTY: ReportTemplate = {
  organization: "",
  unit: "",
  examiner: "",
  reference: "",
  footerNote: "",
};

export const ReportsPanel: React.FC<ReportsPanelProps> = ({ en, onToast }) => {
  const [template, setTemplate] = useState<ReportTemplate>(EMPTY);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [exporting, setExporting] = useState<string | null>(null);
  const [dirty, setDirty] = useState(false);
  const [backupBusy, setBackupBusy] = useState<"export" | "restore" | null>(null);
  const [lastBackup, setLastBackup] = useState<BackupExportResult | null>(null);
  const [lastRestore, setLastRestore] = useState<BackupRestoreResult | null>(null);
  const [activeCase, setActiveCase] = useState<ActiveCaseContext>(() => loadActiveCase());
  const [incidentBusy, setIncidentBusy] = useState(false);
  const [lastIncident, setLastIncident] = useState<IncidentReportResult | null>(null);

  useEffect(() => onActiveCaseChange(setActiveCase), []);

  const applyActiveCaseToTemplate = () => {
    setTemplate((prev) => ({
      ...prev,
      reference: activeCase.caseRef || prev.reference,
      examiner: activeCase.examiner || prev.examiner,
      organization: activeCase.organization || prev.organization,
    }));
    setDirty(true);
    onToast(
      "info",
      en
        ? "Active case fields applied to template. Save to persist."
        : "Data kasus aktif diisikan ke template. Simpan untuk menyimpan perubahan."
    );
  };

  const handleIncidentReport = async () => {
    if (incidentBusy) return;
    setIncidentBusy(true);
    try {
      const res = await api.generateIncidentReport({
        caseRef: template.reference.trim() || activeCase.caseRef,
        examiner: template.examiner.trim() || activeCase.examiner,
        organization: template.organization.trim() || activeCase.organization,
        notes: "",
        redact: { hostname: true, username: true, serial: true, ipMac: true },
      });
      setLastIncident(res);
      onToast(
        "success",
        en
          ? `Incident report created: ${res.reportId} (evidence ${res.evidencePackId}).`
          : `Incident report dibuat: ${res.reportId} (bukti ${res.evidencePackId}).`
      );
    } catch (e) {
      onToast(
        "error",
        `${en ? "Failed to generate incident report" : "Gagal membuat incident report"}: ${errText(e)}`
      );
    } finally {
      setIncidentBusy(false);
    }
  };

  const handleBackup = async () => {
    if (backupBusy) return;
    setBackupBusy("export");
    try {
      const res = await api.exportAppBackup();
      setLastBackup(res);
      onToast(
        "success",
        en
          ? `Backup created: ${res.fileCount} files (${formatBytes(res.totalBytes)}).`
          : `Backup dibuat: ${res.fileCount} file (${formatBytes(res.totalBytes)}).`
      );
    } catch (e) {
      onToast(
        "error",
        `${en ? "Failed to create backup" : "Gagal membuat backup"}: ${errText(e)}`
      );
    } finally {
      setBackupBusy(null);
    }
  };

  const handleRestore = async () => {
    if (backupBusy) return;
    const ok = window.confirm(
      en
        ? "Restore from a SandiDesk backup file?\n\nCurrent configuration files (templates, alert rules, IOC watchlist, baselines, hardening, folder snapshots) will be replaced by the backup contents. Existing audit log files are kept and not overwritten. A safety backup of the current state is created automatically first."
        : "Pulihkan dari file backup SandiDesk?\n\nFile konfigurasi saat ini (template, aturan alert, watchlist IOC, baseline, hardening, snapshot folder) akan diganti dengan isi backup. File audit yang sudah ada dipertahankan dan tidak ditimpa. Backup pengaman kondisi saat ini dibuat otomatis lebih dulu."
    );
    if (!ok) return;
    try {
      const path = await api.pickFile(
        en ? "Select SandiDesk Backup File" : "Pilih File Backup SandiDesk",
        ["json"]
      );
      if (!path) return;
      setBackupBusy("restore");
      const res = await api.restoreAppBackup(path);
      setLastRestore(res);
      onToast(
        res.skipped > 0 ? "info" : "success",
        en
          ? `Restore finished: ${res.restored} files restored, ${res.skipped} skipped. Reload the panel to see restored data.`
          : `Restore selesai: ${res.restored} file dipulihkan, ${res.skipped} dilewati. Muat ulang panel untuk melihat data yang dipulihkan.`
      );
    } catch (e) {
      onToast(
        "error",
        `${en ? "Failed to restore backup" : "Gagal memulihkan backup"}: ${errText(e)}`
      );
    } finally {
      setBackupBusy(null);
    }
  };

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setTemplate(await api.getReportTemplate());
      setDirty(false);
    } catch (e) {
      onToast(
        "error",
        `${en ? "Failed to load report template" : "Gagal memuat template laporan"}: ${errText(e)}`
      );
    } finally {
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [en, onToast]);

  useEffect(() => {
    void load();
  }, [load]);

  const setField = (key: keyof ReportTemplate, value: string) => {
    setTemplate((prev) => ({ ...prev, [key]: value }));
    setDirty(true);
  };

  const handleSave = async () => {
    if (saving) return;
    setSaving(true);
    try {
      const saved = await api.saveReportTemplate(template);
      setTemplate(saved);
      setDirty(false);
      onToast("success", en ? "Report template saved." : "Template laporan disimpan.");
    } catch (e) {
      onToast(
        "error",
        `${en ? "Failed to save report template" : "Gagal menyimpan template laporan"}: ${errText(e)}`
      );
    } finally {
      setSaving(false);
    }
  };

  const doExport = async (
    kind: "processes" | "connections" | "startup",
    fn: () => Promise<string>
  ) => {
    if (exporting) return;
    setExporting(kind);
    try {
      const path = await fn();
      onToast(
        "success",
        en ? `CSV exported: ${path}` : `CSV diekspor: ${path}`
      );
      await api.openInExplorer(path);
    } catch (e) {
      onToast(
        "error",
        `${en ? "Failed to export CSV" : "Gagal mengekspor CSV"}: ${errText(e)}`
      );
    } finally {
      setExporting(null);
    }
  };

  return (
    <div className="space-y-4">
      <div className={CARD_CLS}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1 max-w-2xl">
            <div className="flex items-center gap-2">
              <FileText className="w-4 h-4 text-cyan-400" />
              <h3 className="text-sm font-semibold text-slate-100">
                {en ? "Report Template (Header / Footer)" : "Template Laporan (Kop / Footer)"}
              </h3>
              {dirty && (
                <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-amber-500/15 border border-amber-500/30 text-amber-300">
                  {en ? "Unsaved" : "Belum disimpan"}
                </span>
              )}
            </div>
            <p className="text-xs text-slate-400">
              {en
                ? "Optional metadata printed on HTML reports (Evidence Pack and Baseline Drift). Leave fields empty to hide the letterhead. Reports are local HTML files — open them and use the browser's Print / Save as PDF."
                : "Metadata opsional yang dicetak pada laporan HTML (Evidence Pack dan Baseline Drift). Kosongkan field untuk menyembunyikan kop. Laporan adalah file HTML lokal — buka lalu gunakan Print / Save as PDF dari browser."}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {hasActiveCase(activeCase) && (
              <button
                type="button"
                onClick={applyActiveCaseToTemplate}
                className={BTN_SECONDARY}
                title={en ? "Copy active case fields into this template" : "Salin data kasus aktif ke template ini"}
              >
                <Briefcase className="w-3.5 h-3.5" />
                {en ? "Use Active Case" : "Isi dari Kasus Aktif"}
              </button>
            )}
            <button type="button" onClick={() => void load()} disabled={loading} className={BTN_SECONDARY}>
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
              {en ? "Reload" : "Muat Ulang"}
            </button>
            <button type="button" onClick={() => void handleSave()} disabled={saving} className={BTN_PRIMARY}>
              {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
              {en ? "Save Template" : "Simpan Template"}
            </button>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-1 md:grid-cols-2 gap-3">
          <label className="text-[10px] text-slate-400 space-y-1">
            <span className="block uppercase tracking-wide">{en ? "Organization" : "Instansi / Organisasi"}</span>
            <input
              type="text"
              value={template.organization}
              onChange={(e) => setField("organization", e.target.value)}
              maxLength={160}
              placeholder={en ? "e.g. Government Agency / Company" : "mis. Dinas / Instansi / Perusahaan"}
              className={INPUT_CLS}
            />
          </label>
          <label className="text-[10px] text-slate-400 space-y-1">
            <span className="block uppercase tracking-wide">{en ? "Unit / Work Unit" : "Unit Kerja"}</span>
            <input
              type="text"
              value={template.unit}
              onChange={(e) => setField("unit", e.target.value)}
              maxLength={120}
              placeholder={en ? "e.g. IT Security Unit" : "mis. Bidang TIK / Tim Keamanan"}
              className={INPUT_CLS}
            />
          </label>
          <label className="text-[10px] text-slate-400 space-y-1">
            <span className="block uppercase tracking-wide">{en ? "Examiner" : "Nama Pemeriksa"}</span>
            <input
              type="text"
              value={template.examiner}
              onChange={(e) => setField("examiner", e.target.value)}
              maxLength={120}
              placeholder={en ? "Examiner name" : "Nama pemeriksa / auditor"}
              className={INPUT_CLS}
            />
          </label>
          <label className="text-[10px] text-slate-400 space-y-1">
            <span className="block uppercase tracking-wide">{en ? "Reference / Case No." : "Referensi / No. Kasus"}</span>
            <input
              type="text"
              value={template.reference}
              onChange={(e) => setField("reference", e.target.value)}
              maxLength={120}
              placeholder={en ? "Reference number" : "Nomor surat / kasus / tiket"}
              className={INPUT_CLS}
            />
          </label>
          <label className="text-[10px] text-slate-400 space-y-1 md:col-span-2">
            <span className="block uppercase tracking-wide">{en ? "Footer Note" : "Catatan Footer"}</span>
            <textarea
              value={template.footerNote}
              onChange={(e) => setField("footerNote", e.target.value)}
              maxLength={300}
              rows={2}
              placeholder={en ? "Optional footer note (classification, disclaimer, etc.)" : "Catatan kaki opsional (klasifikasi, disclaimer, dll.)"}
              className={INPUT_CLS}
            />
          </label>
        </div>
        <div className="mt-2 text-[10px] text-slate-500">
          {en
            ? "Template is stored locally in %LOCALAPPDATA%\\SandiDesk\\templates\\report.json and applied to newly generated HTML reports."
            : "Template disimpan lokal di %LOCALAPPDATA%\\SandiDesk\\templates\\report.json dan dipakai pada laporan HTML yang baru dibuat."}
        </div>
      </div>

      <div className={CARD_CLS}>
        <div className="flex items-center gap-2 mb-1">
          <FileSpreadsheet className="w-4 h-4 text-cyan-400" />
          <h3 className="text-sm font-semibold text-slate-100">
            {en ? "CSV Exports" : "Ekspor CSV"}
          </h3>
        </div>
        <p className="text-xs text-slate-400 mb-4">
          {en
            ? "Export current live data to CSV (UTF-8 BOM, Excel-friendly). Files are saved under %LOCALAPPDATA%\\SandiDesk\\reports and the action is recorded in the Audit Trail."
            : "Ekspor data live saat ini ke CSV (UTF-8 BOM, ramah Excel). File disimpan di %LOCALAPPDATA%\\SandiDesk\\reports dan aksi dicatat di Audit Trail."}
        </p>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {[
            {
              kind: "processes" as const,
              title: en ? "Process List" : "Daftar Proses",
              desc: en
                ? "PID, name, user, CPU, memory, status, path."
                : "PID, nama, user, CPU, memori, status, path.",
              icon: Play,
              fn: () => api.exportProcessesCsv(),
            },
            {
              kind: "connections" as const,
              title: en ? "Network Connections" : "Koneksi Jaringan",
              desc: en
                ? "Proto, local/remote, state, PID, process, watchlist matches."
                : "Proto, lokal/remote, state, PID, proses, kecocokan watchlist.",
              icon: Network,
              fn: () => api.exportConnectionsCsv(),
            },
            {
              kind: "startup" as const,
              title: en ? "Startup Items" : "Item Startup",
              desc: en
                ? "Name, command, location, enabled, signature, publisher."
                : "Nama, perintah, lokasi, aktif, tanda tangan, publisher.",
              icon: FileText,
              fn: () => api.exportStartupCsv(),
            },
          ].map((item) => {
            const Icon = item.icon;
            const busy = exporting === item.kind;
            return (
              <div key={item.kind} className="rounded-lg bg-slate-950/50 border border-slate-800 p-4 space-y-3">
                <div className="flex items-center gap-2">
                  <Icon className="w-4 h-4 text-cyan-400" />
                  <div className="text-sm font-semibold text-slate-100">{item.title}</div>
                </div>
                <p className="text-[11px] text-slate-400 min-h-[32px]">{item.desc}</p>
                <button
                  type="button"
                  onClick={() => void doExport(item.kind, item.fn)}
                  disabled={busy || exporting !== null}
                  className={BTN_SECONDARY}
                >
                  {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <FileSpreadsheet className="w-3.5 h-3.5" />}
                  {en ? "Export CSV" : "Ekspor CSV"}
                </button>
              </div>
            );
          })}
        </div>
      </div>

      <div className={CARD_CLS}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1 max-w-2xl">
            <div className="flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 text-cyan-400" />
              <h3 className="text-sm font-semibold text-slate-100">
                {en ? "Combined Incident Report" : "Incident Report Gabungan"}
              </h3>
            </div>
            <p className="text-xs text-slate-400">
              {en
                ? "One-click bundle combining a fresh Evidence Pack, Hardening Checklist, latest Baseline Drift (baseline vs live state), and recent Audit Trail entries. Produces incident.html (print-ready), incident.json, manifest.json, and manifest.sha256 under %LOCALAPPDATA%\\SandiDesk\\reports\\incident\\. Blank template fields automatically fall back to the Active Case above; hostname, username, serial, and IP/MAC are redacted before writing."
                : "Satu klik untuk menggabungkan Paket Bukti baru, Hardening Checklist, Drift Baseline terbaru (baseline vs kondisi live), dan entri Jejak Audit terbaru. Menghasilkan incident.html (siap cetak), incident.json, manifest.json, dan manifest.sha256 di %LOCALAPPDATA%\\SandiDesk\\reports\\incident\\. Field template yang kosong otomatis memakai Kasus Aktif di atas; hostname, username, serial, dan IP/MAC disensor sebelum ditulis."}
            </p>
            {hasActiveCase(activeCase) && (
              <p className="text-[11px] text-cyan-300/90 flex items-center gap-1.5 pt-0.5">
                <Briefcase className="w-3 h-3 shrink-0" />
                <span>
                  {en ? "Fallback active case:" : "Fallback kasus aktif:"}{" "}
                  {[activeCase.caseRef, activeCase.examiner, activeCase.organization].filter(Boolean).join(" · ")}
                </span>
              </p>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void handleIncidentReport()}
              disabled={incidentBusy}
              className={BTN_PRIMARY}
            >
              {incidentBusy ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <ShieldAlert className="w-3.5 h-3.5" />
              )}
              {incidentBusy
                ? en
                  ? "Collecting..."
                  : "Mengumpulkan..."
                : en
                  ? "Generate Incident Report"
                  : "Buat Incident Report"}
            </button>
          </div>
        </div>

        {lastIncident && (
          <div className="mt-3 rounded-lg bg-cyan-500/10 border border-cyan-500/25 px-3 py-2.5 text-[11px] text-cyan-100 space-y-1.5">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-semibold">
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5" />
                {lastIncident.reportId}
              </span>
              <span>{formatBytes(lastIncident.totalBytes)}</span>
              {lastIncident.hardeningScore !== null && (
                <span>
                  {en ? "Hardening" : "Hardening"}: {lastIncident.hardeningScore}/100
                </span>
              )}
              {lastIncident.securityScore !== null && (
                <span>
                  {en ? "Security" : "Keamanan"}: {lastIncident.securityScore}/100
                </span>
              )}
              <span>
                {en ? "Baseline drift" : "Drift baseline"}:{" "}
                {lastIncident.baselineId
                  ? `${lastIncident.baselineTotalChanges} ${en ? "changes" : "perubahan"}`
                  : en
                    ? "no baseline"
                    : "belum ada"}
              </span>
              <span>
                {en ? "Audit" : "Audit"}: {lastIncident.auditCount}
              </span>
            </div>
            <div className="text-cyan-100/80">
              {en ? "Evidence pack" : "Paket bukti"}:{" "}
              <span className="font-mono">{lastIncident.evidencePackId}</span>
            </div>
            <div className="flex items-start gap-2">
              <span className="font-mono break-all text-cyan-100/80">{lastIncident.htmlPath}</span>
              <button
                type="button"
                onClick={() => void api.openInExplorer(lastIncident.htmlPath)}
                className="shrink-0 inline-flex items-center gap-1 text-cyan-200 hover:text-white underline cursor-pointer"
              >
                <FolderOpen className="w-3 h-3" />
                {en ? "Show" : "Buka"}
              </button>
            </div>
            {lastIncident.warnings.length > 0 && (
              <div className="space-y-1 pt-1">
                {lastIncident.warnings.map((w, i) => (
                  <div key={i} className="flex items-start gap-1.5 text-amber-200">
                    <AlertTriangle className="w-3 h-3 shrink-0 mt-0.5" />
                    <span>{w}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      <div className={CARD_CLS}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1 max-w-2xl">
            <div className="flex items-center gap-2">
              <Download className="w-4 h-4 text-cyan-400" />
              <h3 className="text-sm font-semibold text-slate-100">
                {en ? "Backup & Restore SandiDesk Data" : "Backup & Restore Data SandiDesk"}
              </h3>
            </div>
            <p className="text-xs text-slate-400">
              {en
                ? "Export your local SandiDesk data into one JSON bundle: audit trail, baselines, report template, alert rules & history, IOC watchlist, hardening notes, and folder snapshots. Useful before reinstalling Windows or moving to another PC. Evidence packs, generated reports, and the VirusTotal API key are not included (the API key stays in Windows Credential Manager)."
                : "Ekspor data lokal SandiDesk ke satu bundel JSON: audit trail, baseline, template laporan, aturan & riwayat alert, watchlist IOC, catatan hardening, dan snapshot folder. Berguna sebelum install ulang Windows atau pindah PC. Paket bukti, laporan hasil generate, dan API key VirusTotal tidak disertakan (API key tetap di Windows Credential Manager)."}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void handleBackup()}
              disabled={backupBusy !== null}
              className={BTN_PRIMARY}
            >
              {backupBusy === "export" ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Download className="w-3.5 h-3.5" />
              )}
              {en ? "Create Backup" : "Buat Backup"}
            </button>
            <button
              type="button"
              onClick={() => void handleRestore()}
              disabled={backupBusy !== null}
              className={BTN_SECONDARY}
            >
              {backupBusy === "restore" ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Upload className="w-3.5 h-3.5" />
              )}
              {en ? "Restore from File..." : "Pulihkan dari File..."}
            </button>
          </div>
        </div>

        {lastBackup && (
          <div className="mt-3 rounded-lg bg-emerald-500/10 border border-emerald-500/25 px-3 py-2.5 text-[11px] text-emerald-200 space-y-1">
            <div className="flex items-center gap-1.5 font-semibold">
              <CheckCircle2 className="w-3.5 h-3.5" />
              {en ? "Latest backup" : "Backup terakhir"}: {lastBackup.fileCount}{" "}
              {en ? "files" : "file"} &middot; {formatBytes(lastBackup.totalBytes)}
            </div>
            <div className="flex items-center gap-2">
              <span className="font-mono break-all text-emerald-100/80">{lastBackup.path}</span>
              <button
                type="button"
                onClick={() => void api.openInExplorer(lastBackup.path)}
                className="shrink-0 inline-flex items-center gap-1 text-emerald-200 hover:text-white underline cursor-pointer"
              >
                <FolderOpen className="w-3 h-3" />
                {en ? "Show" : "Buka"}
              </button>
            </div>
          </div>
        )}

        {lastRestore && (
          <div className="mt-3 rounded-lg bg-cyan-500/10 border border-cyan-500/25 px-3 py-2.5 text-[11px] text-cyan-100 space-y-1.5">
            <div className="flex items-center gap-1.5 font-semibold">
              <CheckCircle2 className="w-3.5 h-3.5" />
              {en ? "Restore result" : "Hasil restore"}: {lastRestore.restored}{" "}
              {en ? "restored" : "dipulihkan"}, {lastRestore.skipped} {en ? "skipped" : "dilewati"}
            </div>
            {lastRestore.safetyBackupPath && (
              <div className="text-cyan-100/80">
                {en ? "Safety backup of previous state" : "Backup pengaman kondisi sebelumnya"}:{" "}
                <span className="font-mono break-all">{lastRestore.safetyBackupPath}</span>
              </div>
            )}
            {lastRestore.warnings.length > 0 && (
              <div className="space-y-1 pt-1">
                {lastRestore.warnings.map((w, i) => (
                  <div key={i} className="flex items-start gap-1.5 text-amber-200">
                    <AlertTriangle className="w-3 h-3 shrink-0 mt-0.5" />
                    <span>{w}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        <div className="mt-2 text-[10px] text-slate-500">
          {en
            ? "Backups are saved to %LOCALAPPDATA%\\SandiDesk\\backups\\. A pre-restore safety backup is created automatically before any restore. Audit log files are append-only and never overwritten."
            : "Backup disimpan ke %LOCALAPPDATA%\\SandiDesk\\backups\\. Backup pengaman pre-restore dibuat otomatis sebelum restore. File audit bersifat append-only dan tidak pernah ditimpa."}
        </div>
      </div>

      <div className="rounded-lg bg-slate-900/60 border border-slate-800 px-4 py-3 text-[11px] text-slate-400 flex items-start gap-2">
        <FileText className="w-3.5 h-3.5 shrink-0 mt-0.5 text-slate-500" />
        <span>
          {en
            ? "Tip: for a PDF report, generate an Evidence Pack or export a Baseline Diff (HTML), open the HTML file, then use your browser's Print dialog and choose \"Save as PDF\". The report template above is applied automatically."
            : "Tips: untuk laporan PDF, buat Evidence Pack atau ekspor Baseline Diff (HTML), buka file HTML, lalu gunakan dialog Print browser dan pilih \"Save as PDF\". Template laporan di atas diterapkan otomatis."}
        </span>
      </div>
    </div>
  );
};
