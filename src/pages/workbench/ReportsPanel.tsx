import React, { useCallback, useEffect, useState } from "react";
import {
  FileSpreadsheet,
  FileText,
  Loader2,
  Network,
  Play,
  RefreshCw,
  Save,
} from "lucide-react";
import { api } from "../../api";
import type { ReportTemplate } from "../../types";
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
          <div className="flex items-center gap-2">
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
              <div key={item.kind} className="rounded-md bg-slate-950/50 border border-slate-800 p-4 space-y-3">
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

      <div className="rounded-md bg-slate-900/60 border border-slate-800 px-4 py-3 text-[11px] text-slate-400 flex items-start gap-2">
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
