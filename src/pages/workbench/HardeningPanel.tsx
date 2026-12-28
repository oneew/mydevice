import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  FileCheck2,
  HelpCircle,
  Loader2,
  RefreshCw,
  RotateCcw,
  Save,
  ShieldCheck,
  Wrench,
  XCircle,
} from "lucide-react";
import { api } from "../../api";
import type { HardeningItem, HardeningReport } from "../../types";
import { BTN_PRIMARY, BTN_SECONDARY, CARD_CLS, INPUT_CLS, errText } from "./shared";

interface HardeningPanelProps {
  en: boolean;
  onToast: (type: "success" | "error" | "info", text: string) => void;
  onOpenEvidence?: () => void;
}

const CATEGORY_LABELS: Record<string, { id: string; en: string }> = {
  account: { id: "Akun", en: "Account" },
  system: { id: "Sistem", en: "System" },
  network: { id: "Jaringan", en: "Network" },
  privacy: { id: "Privasi", en: "Privacy" },
  update: { id: "Update", en: "Update" },
};

const STATUS_META: Record<
  string,
  { id: string; en: string; badge: string; dot: string; icon: React.ComponentType<{ className?: string }> }
> = {
  ok: {
    id: "OK",
    en: "OK",
    badge: "bg-emerald-500/15 border-emerald-500/30 text-emerald-300",
    dot: "bg-emerald-400",
    icon: CheckCircle2,
  },
  recommend: {
    id: "Rekomendasi",
    en: "Recommend",
    badge: "bg-amber-500/15 border-amber-500/30 text-amber-300",
    dot: "bg-amber-400",
    icon: AlertTriangle,
  },
  fail: {
    id: "Gagal",
    en: "Fail",
    badge: "bg-rose-500/15 border-rose-500/30 text-rose-300",
    dot: "bg-rose-400",
    icon: XCircle,
  },
  unknown: {
    id: "Tidak diketahui",
    en: "Unknown",
    badge: "bg-slate-800 border-slate-700 text-slate-300",
    dot: "bg-slate-500",
    icon: HelpCircle,
  },
};

type StatusFilter = "all" | "ok" | "recommend" | "fail" | "unknown";

function categoryLabel(cat: string, en: boolean): string {
  const entry = CATEGORY_LABELS[cat];
  if (!entry) return cat;
  return en ? entry.en : entry.id;
}

function statusLabel(status: string, en: boolean): string {
  const meta = STATUS_META[status];
  if (!meta) return status;
  return en ? meta.en : meta.id;
}

export const HardeningPanel: React.FC<HardeningPanelProps> = ({ en, onToast, onOpenEvidence }) => {
  const [report, setReport] = useState<HardeningReport | null>(null);
  const [loading, setLoading] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [filter, setFilter] = useState<StatusFilter>("all");
  const [reference, setReference] = useState("");
  const [savingRef, setSavingRef] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.runHardeningChecklist();
      setReport(res);
      setReference(res.policyReference);
    } catch (e) {
      onToast(
        "error",
        `${en ? "Failed to run hardening checklist" : "Gagal menjalankan hardening checklist"}: ${errText(e)}`
      );
    } finally {
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [en, onToast]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleReferenceChange = (value: string) => {
    setReference(value);
  };

  const handleFix = async (item: HardeningItem) => {
    const ok = window.confirm(
      en
        ? `Apply automatic fix for "${item.title}"?\n\nThe previous registry value is backed up and can be reverted. The action will be recorded in the Audit Trail.`
        : `Terapkan perbaikan otomatis untuk "${item.title}"?\n\nNilai registry sebelumnya dicadangkan dan dapat dibatalkan. Tindakan ini dicatat di Audit Trail.`
    );
    if (!ok) return;
    setBusyId(item.id);
    try {
      const res = await api.fixHardeningItem(item.id);
      onToast(
        "success",
        res.changed
          ? en
            ? `Fix applied: ${res.message}`
            : `Perbaikan diterapkan: ${res.message}`
          : en
          ? `No change needed: ${res.message}`
          : `Tidak ada perubahan: ${res.message}`
      );
      await load();
    } catch (e) {
      onToast(
        "error",
        `${en ? "Failed to apply fix" : "Gagal menerapkan perbaikan"}: ${errText(e)}`
      );
    } finally {
      setBusyId(null);
    }
  };

  const handleRevert = async (item: HardeningItem) => {
    const ok = window.confirm(
      en
        ? `Revert "${item.title}" to the backed-up value?\n\nThis action will be recorded in the Audit Trail.`
        : `Batalkan perubahan "${item.title}" dan kembalikan nilai cadangan?\n\nTindakan ini dicatat di Audit Trail.`
    );
    if (!ok) return;
    setBusyId(item.id);
    try {
      const res = await api.revertHardeningItem(item.id);
      onToast(
        "success",
        en ? `Reverted: ${res.message}` : `Perubahan dibatalkan: ${res.message}`
      );
      await load();
    } catch (e) {
      onToast(
        "error",
        `${en ? "Failed to revert change" : "Gagal membatalkan perubahan"}: ${errText(e)}`
      );
    } finally {
      setBusyId(null);
    }
  };

  const handleSaveReference = async () => {
    if (savingRef) return;
    setSavingRef(true);
    try {
      const saved = await api.saveHardeningReference(reference);
      setReference(saved);
      setReport((prev) => (prev ? { ...prev, policyReference: saved } : prev));
      onToast(
        "success",
        en ? "Policy reference saved." : "Referensi kebijakan disimpan."
      );
    } catch (e) {
      onToast(
        "error",
        `${en ? "Failed to save policy reference" : "Gagal menyimpan referensi kebijakan"}: ${errText(e)}`
      );
    } finally {
      setSavingRef(false);
    }
  };

  const filtered = useMemo(() => {
    if (!report) return [];
    if (filter === "all") return report.items;
    return report.items.filter((it) => it.status === filter);
  }, [report, filter]);

  const scoreTone = useMemo(() => {
    const score = report?.score ?? 0;
    if (score >= 80) return { text: "text-emerald-300", bar: "bg-emerald-500", border: "border-emerald-500/30" };
    if (score >= 60) return { text: "text-amber-300", bar: "bg-amber-500", border: "border-amber-500/30" };
    return { text: "text-rose-300", bar: "bg-rose-500", border: "border-rose-500/30" };
  }, [report]);

  const filters: { id: StatusFilter; label: string; count: number }[] = report
    ? [
        { id: "all", label: en ? "All" : "Semua", count: report.items.length },
        { id: "ok", label: en ? "OK" : "OK", count: report.counts.ok },
        { id: "recommend", label: en ? "Recommend" : "Rekomendasi", count: report.counts.recommend },
        { id: "fail", label: en ? "Fail" : "Gagal", count: report.counts.fail },
        { id: "unknown", label: en ? "Unknown" : "Tidak diketahui", count: report.counts.unknown },
      ]
    : [];

  return (
    <div className="space-y-4">
      {/* Skor & ringkasan */}
      <div className={CARD_CLS}>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-cyan-400" />
              <h3 className="text-sm font-semibold text-slate-100">
                {en ? "Windows Hardening Checklist" : "Checklist Hardening Windows"}
              </h3>
              {report && (
                <span
                  className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded border ${
                    report.isAdmin
                      ? "bg-emerald-500/15 border-emerald-500/30 text-emerald-300"
                      : "bg-amber-500/15 border-amber-500/30 text-amber-300"
                  }`}
                >
                  {report.isAdmin ? (en ? "Administrator" : "Administrator") : en ? "Standard user" : "Pengguna standar"}
                </span>
              )}
            </div>
            <p className="text-xs text-slate-400 max-w-2xl">
              {en
                ? "Checks key Windows security settings automatically. Fix buttons only appear for safe, reversible registry changes (backed up and recorded in the Audit Trail). The result is also included in the Evidence Pack."
                : "Memeriksa pengaturan keamanan Windows utama secara otomatis. Tombol Perbaiki hanya muncul untuk perubahan registry yang aman dan reversibel (dicadangkan dan tercatat di Audit Trail). Hasilnya juga disertakan pada Evidence Pack."}
            </p>
          </div>
          <div className="flex items-center gap-2">
            {onOpenEvidence && (
              <button type="button" onClick={onOpenEvidence} className={BTN_SECONDARY}>
                <FileCheck2 className="w-3.5 h-3.5" />
                {en ? "Open Evidence Pack" : "Buka Evidence Pack"}
              </button>
            )}
            <button type="button" onClick={() => void load()} disabled={loading} className={BTN_SECONDARY}>
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
              {en ? "Re-check" : "Periksa Ulang"}
            </button>
          </div>
        </div>

        {report && (
          <>
            <div className="mt-4 flex flex-wrap items-end gap-4">
              <div>
                <div className="text-[11px] uppercase tracking-wide text-slate-500">
                  {en ? "Hardening Score" : "Skor Hardening"}
                </div>
                <div className={`text-3xl font-bold leading-none ${scoreTone.text}`}>
                  {report.score}
                  <span className="text-sm font-medium text-slate-500">/100</span>
                </div>
              </div>
              <div className="flex-1 min-w-[180px]">
                <div className="h-2 rounded-full bg-slate-800 overflow-hidden">
                  <div className={`h-full ${scoreTone.bar} transition-all`} style={{ width: `${report.score}%` }} />
                </div>
                <div className="mt-1.5 text-[10px] text-slate-500 font-mono">
                  {en ? "Generated" : "Dibuat"}: {report.generatedAt}
                </div>
              </div>
            </div>

            <div className="mt-4 grid grid-cols-2 sm:grid-cols-4 gap-2">
              {(["ok", "recommend", "fail", "unknown"] as const).map((st) => {
                const meta = STATUS_META[st];
                const Icon = meta.icon;
                return (
                  <div
                    key={st}
                    className={`rounded-md border px-3 py-2 flex items-center justify-between gap-2 ${meta.badge}`}
                  >
                    <span className="flex items-center gap-1.5 text-[11px] font-semibold">
                      <Icon className="w-3.5 h-3.5" />
                      {statusLabel(st, en)}
                    </span>
                    <span className="text-base font-bold">
                      {st === "ok"
                        ? report.counts.ok
                        : st === "recommend"
                        ? report.counts.recommend
                        : st === "fail"
                        ? report.counts.fail
                        : report.counts.unknown}
                    </span>
                  </div>
                );
              })}
            </div>

            {!report.isAdmin && (
              <div className="mt-4 rounded-md bg-amber-950/25 border border-amber-500/30 px-3 py-2 text-[11px] text-amber-200 flex items-start gap-2">
                <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                <span>
                  {en
                    ? "SandiDesk is not running as Administrator. Some checks may show Unknown, and HKLM fixes require Administrator rights."
                    : "SandiDesk tidak berjalan sebagai Administrator. Sebagian pemeriksaan bisa Unknown, dan perbaikan HKLM membutuhkan hak Administrator."}
                </span>
              </div>
            )}

            {report.warnings.length > 0 && (
              <div className="mt-3 rounded-md bg-slate-950/60 border border-slate-800 px-3 py-2 text-[11px] text-slate-400 space-y-0.5">
                <div className="font-semibold text-slate-300">{en ? "Warnings" : "Peringatan"}</div>
                {report.warnings.map((w, i) => (
                  <div key={i}>&bull; {w}</div>
                ))}
              </div>
            )}
          </>
        )}
      </div>

      {/* Referensi kebijakan */}
      <div className={CARD_CLS}>
        <div className="text-xs font-semibold text-slate-200">
          {en ? "Policy Reference (optional)" : "Referensi Kebijakan (opsional)"}
        </div>
        <p className="text-[11px] text-slate-400 mt-0.5 mb-2">
          {en
            ? "Free-text reference to your internal policy, standard, or regulation (e.g. ISO 27001, Indeks KAMI, internal SOP). Stored locally and printed on reports."
            : "Teks bebas untuk merujuk kebijakan internal, standar, atau regulasi (mis. ISO 27001, Indeks KAMI, SOP internal). Disimpan lokal dan tercetak pada laporan."}
        </p>
        <div className="flex flex-wrap gap-2">
          <input
            type="text"
            value={reference}
            onChange={(e) => handleReferenceChange(e.target.value)}
            maxLength={600}
            placeholder={en ? "e.g. Internal Policy No. 12/2026 / ISO 27001 A.8" : "mis. Kebijakan Internal No. 12/2026 / ISO 27001 A.8"}
            className={`${INPUT_CLS} flex-1 min-w-[220px]`}
          />
          <button
            type="button"
            onClick={() => void handleSaveReference()}
            disabled={savingRef}
            className={BTN_PRIMARY}
          >
            {savingRef ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
            {en ? "Save Reference" : "Simpan Referensi"}
          </button>
        </div>
      </div>

      {/* Filter status */}
      {report && (
        <div className="flex flex-wrap gap-1.5">
          {filters.map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setFilter(f.id)}
              className={`px-3 py-1.5 rounded-md text-xs font-medium border transition cursor-pointer ${
                filter === f.id
                  ? "bg-slate-800 border-slate-600 text-slate-50"
                  : "bg-slate-900/60 border-slate-800 text-slate-400 hover:text-slate-100"
              }`}
            >
              {f.label} <span className="opacity-60 font-mono">({f.count})</span>
            </button>
          ))}
        </div>
      )}

      {/* Daftar item */}
      {loading && !report ? (
        <div className="rounded-md bg-slate-900 border border-slate-800 p-5 flex items-center justify-center gap-2 text-xs text-slate-400">
          <Loader2 className="w-4 h-4 animate-spin" />
          {en ? "Checking Windows hardening..." : "Memeriksa hardening Windows..."}
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-md bg-slate-900 border border-slate-800 p-5 text-center text-xs text-slate-400">
          {en ? "No checklist items in this filter." : "Tidak ada item checklist pada filter ini."}
        </div>
      ) : (
        <div className="space-y-2.5">
          {filtered.map((item) => {
            const meta = STATUS_META[item.status] ?? STATUS_META.unknown;
            const StatusIcon = meta.icon;
            const busy = busyId === item.id;
            const canFix = item.fixable && item.status !== "ok";
            return (
              <div key={item.id} className={CARD_CLS}>
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border text-[10px] font-bold uppercase ${meta.badge}`}
                      >
                        <StatusIcon className="w-3 h-3" />
                        {statusLabel(item.status, en)}
                      </span>
                      <span className="font-semibold text-sm text-slate-100">{item.title}</span>
                      <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-800 text-slate-400 border border-slate-700">
                        {categoryLabel(item.category, en)}
                      </span>
                      <span className="text-[10px] font-mono text-slate-600">{item.id}</span>
                    </div>
                    <p className="text-[11px] text-slate-400">{item.description}</p>
                    <div className="text-xs text-slate-200">
                      <span className="text-slate-500">
                        {en ? "Current: " : "Kondisi: "}
                      </span>
                      <span className="font-mono text-[11px]">{item.current}</span>
                    </div>
                    {item.status !== "ok" && (
                      <div className="text-xs text-slate-300">
                        <span className="text-slate-500">
                          {en ? "Recommendation: " : "Rekomendasi: "}
                        </span>
                        {item.recommendation}
                      </div>
                    )}
                    <div className="text-[10px] text-slate-500 font-mono">
                      {item.reference}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {canFix && (
                      <button
                        type="button"
                        onClick={() => void handleFix(item)}
                        disabled={busy}
                        className={BTN_PRIMARY}
                        title={
                          en
                            ? "Apply safe, reversible registry fix (backed up + audit logged)"
                            : "Terapkan perbaikan registry aman & reversibel (dicadangkan + tercatat audit)"
                        }
                      >
                        {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Wrench className="w-3.5 h-3.5" />}
                        {en ? "Fix" : "Perbaiki"}
                      </button>
                    )}
                    {item.revertible && (
                      <button
                        type="button"
                        onClick={() => void handleRevert(item)}
                        disabled={busy}
                        className={BTN_SECONDARY}
                        title={
                          en
                            ? "Restore the previous registry value from backup"
                            : "Kembalikan nilai registry sebelumnya dari cadangan"
                        }
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        {en ? "Revert" : "Batalkan"}
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
