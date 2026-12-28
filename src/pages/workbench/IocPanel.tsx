import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Crosshair,
  FileUp,
  Info,
  Loader2,
  Radar,
  ShieldAlert,
  Trash2,
  X,
} from "lucide-react";
import { api } from "../../api";
import type { IocEntry, IocScanReport, IocWatchlist } from "../../types";
import { BTN_DANGER, BTN_PRIMARY, BTN_SECONDARY, CARD_CLS, errText } from "./shared";

interface IocPanelProps {
  en: boolean;
  onToast: (type: "success" | "error" | "info", text: string) => void;
}

function truncateHash(v: string): string {
  if (v.length <= 22) return v;
  return `${v.slice(0, 14)}…${v.slice(-6)}`;
}

const KIND_LABELS: Record<string, { id: string; en: string }> = {
  sha256: { id: "Hash SHA-256", en: "SHA-256 hash" },
  filename: { id: "Nama file", en: "Filename" },
  port: { id: "Port", en: "Port" },
  remoteIp: { id: "IP remote", en: "Remote IP" },
  remote_ip: { id: "IP remote", en: "Remote IP" },
};

function kindLabel(kind: string, en: boolean): string {
  const entry = KIND_LABELS[kind];
  if (!entry) return kind;
  return en ? entry.en : entry.id;
}

export const IocPanel: React.FC<IocPanelProps> = ({ en, onToast }) => {
  const [watchlist, setWatchlist] = useState<IocWatchlist | null>(null);
  const [loading, setLoading] = useState(false);
  const [importing, setImporting] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [clearing, setClearing] = useState(false);
  const [removingId, setRemovingId] = useState<string | null>(null);
  const [scanReport, setScanReport] = useState<IocScanReport | null>(null);
  const [lastImport, setLastImport] = useState<{ added: number; updated: number; skipped: number; total: number; warnings: string[] } | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setWatchlist(await api.getIocWatchlist());
    } catch (e) {
      onToast(
        "error",
        `${en ? "Failed to load IOC watchlist" : "Gagal memuat watchlist IOC"}: ${errText(e)}`
      );
    } finally {
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [en, onToast]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleImport = async () => {
    if (importing) return;
    try {
      const path = await api.pickFile(
        en ? "Import IOC Watchlist (CSV / JSON)" : "Impor Watchlist IOC (CSV / JSON)",
        ["csv", "json"]
      );
      if (!path) return;
      setImporting(true);
      const res = await api.importIocFile(path);
      setLastImport(res);
      onToast(
        "success",
        en
          ? `Watchlist imported: ${res.added} added, ${res.updated} updated, ${res.skipped} skipped (total ${res.total}).`
          : `Watchlist diimpor: ${res.added} baru, ${res.updated} diperbarui, ${res.skipped} dilewati (total ${res.total}).`
      );
      await load();
    } catch (e) {
      onToast(
        "error",
        `${en ? "Failed to import watchlist" : "Gagal mengimpor watchlist"}: ${errText(e)}`
      );
    } finally {
      setImporting(false);
    }
  };

  const handleScan = async () => {
    if (scanning) return;
    setScanning(true);
    try {
      const rep = await api.scanIocWatchlist();
      setScanReport(rep);
      onToast(
        rep.matches.length > 0 ? "info" : "success",
        rep.matches.length > 0
          ? en
            ? `Watchlist scan found ${rep.matches.length} match(es).`
            : `Pemindaian watchlist menemukan ${rep.matches.length} kecocokan.`
          : en
          ? "Watchlist scan finished with no matches."
          : "Pemindaian watchlist selesai tanpa kecocokan."
      );
      await load();
    } catch (e) {
      onToast(
        "error",
        `${en ? "Failed to scan watchlist" : "Gagal memindai watchlist"}: ${errText(e)}`
      );
    } finally {
      setScanning(false);
    }
  };

  const handleRemove = async (entry: IocEntry) => {
    setRemovingId(entry.id);
    try {
      const next = await api.removeIocEntry(entry.id);
      setWatchlist(next);
      onToast(
        "success",
        en ? "Watchlist entry removed." : "Entri watchlist dihapus."
      );
    } catch (e) {
      onToast(
        "error",
        `${en ? "Failed to remove entry" : "Gagal menghapus entri"}: ${errText(e)}`
      );
    } finally {
      setRemovingId(null);
    }
  };

  const handleClear = async () => {
    const count = watchlist?.entries.length ?? 0;
    if (count === 0) return;
    const ok = window.confirm(
      en
        ? `Clear all ${count} watchlist entries? This cannot be undone (the action is recorded in the Audit Trail).`
        : `Kosongkan semua ${count} entri watchlist? Tindakan ini tidak dapat dibatalkan (tercatat di Audit Trail).`
    );
    if (!ok) return;
    setClearing(true);
    try {
      const msg = await api.clearIocWatchlist();
      setScanReport(null);
      onToast("success", msg);
      await load();
    } catch (e) {
      onToast(
        "error",
        `${en ? "Failed to clear watchlist" : "Gagal mengosongkan watchlist"}: ${errText(e)}`
      );
    } finally {
      setClearing(false);
    }
  };

  const entries = watchlist?.entries ?? [];
  const stats = useMemo(() => {
    const s = { hash: 0, filename: 0, port: 0, ip: 0 };
    for (const e of entries) {
      if (e.sha256) s.hash += 1;
      if (e.filename) s.filename += 1;
      if (e.port != null) s.port += 1;
      if (e.remoteIp) s.ip += 1;
    }
    return s;
  }, [entries]);

  return (
    <div className="space-y-4">
      {/* Header & aksi */}
      <div className={CARD_CLS}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1 max-w-2xl">
            <div className="flex items-center gap-2">
              <Radar className="w-4 h-4 text-cyan-400" />
              <h3 className="text-sm font-semibold text-slate-100">
                {en ? "Local IOC Watchlist" : "Watchlist IOC Lokal"}
              </h3>
              <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-slate-800 border border-slate-700 text-slate-300">
                {entries.length} {en ? "entries" : "entri"}
              </span>
            </div>
            <p className="text-xs text-slate-400">
              {en
                ? "Manually imported Indicators of Compromise (offline, no automatic feed download). Matches are tagged as \"Watchlist match\" during process scans, file scans, network connection listing, CSV exports, and the Evidence Pack."
                : "Indikator Kompromi (IOC) yang diimpor manual (offline, tanpa unduh feed otomatis). Kecocokan ditandai \"Watchlist match\" saat pemindaian proses, pemindaian file, daftar koneksi jaringan, ekspor CSV, dan Evidence Pack."}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" onClick={() => void handleImport()} disabled={importing} className={BTN_PRIMARY}>
              {importing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <FileUp className="w-3.5 h-3.5" />}
              {en ? "Import CSV/JSON" : "Impor CSV/JSON"}
            </button>
            <button type="button" onClick={() => void handleScan()} disabled={scanning} className={BTN_SECONDARY}>
              {scanning ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Crosshair className="w-3.5 h-3.5" />}
              {en ? "Scan Now" : "Pindai Sekarang"}
            </button>
            <button
              type="button"
              onClick={() => void handleClear()}
              disabled={clearing || entries.length === 0}
              className={BTN_DANGER}
            >
              <Trash2 className="w-3.5 h-3.5" />
              {en ? "Clear All" : "Kosongkan"}
            </button>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-2 sm:grid-cols-4 gap-2">
          {[
            { label: en ? "SHA-256 entries" : "Entri SHA-256", value: stats.hash },
            { label: en ? "Filename entries" : "Entri nama file", value: stats.filename },
            { label: en ? "Port entries" : "Entri port", value: stats.port },
            { label: en ? "Remote IP entries" : "Entri IP remote", value: stats.ip },
          ].map((s) => (
            <div key={s.label} className="rounded-md bg-slate-950/60 border border-slate-800 px-3 py-2">
              <div className="text-[10px] uppercase tracking-wide text-slate-500">{s.label}</div>
              <div className="text-lg font-bold text-slate-100">{s.value}</div>
            </div>
          ))}
        </div>

        {/* Peringatan keterbatasan */}
        <div className="mt-4 rounded-md bg-amber-950/20 border border-amber-500/25 px-3 py-2.5 text-[11px] text-amber-200/90 flex items-start gap-2">
          <Info className="w-3.5 h-3.5 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <div>
              {en
                ? "Limitations: this watchlist is static and local. It does not download threat feeds, can only match exact hashes/filenames/ports/IPs you import, and hashes at most 300 files up to 64 MB each per scan (process scan). A match is an indicator, not proof of compromise — verify manually."
                : "Keterbatasan: watchlist ini statis dan lokal. Tidak mengunduh feed ancaman, hanya mencocokkan hash/nama file/port/IP persis seperti yang Anda impor, dan saat scan proses hanya meng-hash maks 300 file berukuran <= 64 MB. Kecocokan adalah indikator, bukan bukti kompromi — verifikasi manual."}
            </div>
            <div className="font-mono text-[10px] text-amber-200/70">
              CSV: sha256,filename,port,remote_ip,note &middot; JSON: array objek dengan field camelCase/snake_case &middot; max 512 KB, 5000 {en ? "entries" : "entri"}
            </div>
          </div>
        </div>

        {lastImport && (
          <div className="mt-3 rounded-md bg-slate-950/60 border border-slate-800 px-3 py-2 text-[11px] text-slate-300">
            <span className="font-semibold text-slate-200">{en ? "Last import:" : "Impor terakhir:"}</span>{" "}
            +{lastImport.added} / ~{lastImport.updated} / skip {lastImport.skipped} &middot; total {lastImport.total}
            {lastImport.warnings.length > 0 && (
              <ul className="mt-1 text-amber-200/80 space-y-0.5">
                {lastImport.warnings.slice(0, 6).map((w, i) => (
                  <li key={i}>&bull; {w}</li>
                ))}
              </ul>
            )}
          </div>
        )}
      </div>

      {/* Hasil scan */}
      {scanReport && (
        <div className={CARD_CLS}>
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="flex items-center gap-2">
              {scanReport.matches.length > 0 ? (
                <ShieldAlert className="w-4 h-4 text-rose-400" />
              ) : (
                <CheckCircle2 className="w-4 h-4 text-emerald-400" />
              )}
              <h3 className="text-sm font-semibold text-slate-100">
                {en ? "Watchlist Scan Result" : "Hasil Pemindaian Watchlist"}
              </h3>
            </div>
            <button
              type="button"
              onClick={() => setScanReport(null)}
              className="p-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer"
              title={en ? "Dismiss" : "Tutup"}
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="mt-2 text-[11px] text-slate-400 font-mono">
            {scanReport.scannedAt} &middot; {en ? "processes" : "proses"}: {scanReport.processesScanned} &middot;{" "}
            {en ? "connections" : "koneksi"}: {scanReport.connectionsScanned} &middot;{" "}
            {en ? "entries" : "entri"}: {scanReport.entries}
          </div>
          {scanReport.warnings.length > 0 && (
            <div className="mt-2 text-[11px] text-amber-200/80 space-y-0.5">
              {scanReport.warnings.map((w, i) => (
                <div key={i}>&bull; {w}</div>
              ))}
            </div>
          )}
          {scanReport.matches.length === 0 ? (
            <div className="mt-3 text-xs text-emerald-300">
              {en
                ? "No processes or connections matched the current watchlist."
                : "Tidak ada proses atau koneksi yang cocok dengan watchlist saat ini."}
            </div>
          ) : (
            <div className="mt-3 space-y-2">
              {scanReport.matches.map((m, i) => (
                <div
                  key={i}
                  className="rounded-md bg-rose-950/25 border border-rose-500/30 px-3 py-2 text-xs space-y-0.5"
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="px-1.5 py-0.5 rounded bg-rose-500/20 text-rose-200 text-[10px] font-bold uppercase">
                      Watchlist match [{kindLabel(m.kind, en)}]
                    </span>
                    <span className="font-mono text-[11px] text-rose-100 break-all">{m.value}</span>
                    {m.note && <span className="text-slate-300">— {m.note}</span>}
                  </div>
                  <div className="text-[11px] text-slate-400 font-mono break-all">{m.target}</div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Daftar entri */}
      {loading && !watchlist ? (
        <div className="rounded-md bg-slate-900 border border-slate-800 p-5 flex items-center justify-center gap-2 text-xs text-slate-400">
          <Loader2 className="w-4 h-4 animate-spin" />
          {en ? "Loading watchlist..." : "Memuat watchlist..."}
        </div>
      ) : entries.length === 0 ? (
        <div className="rounded-md bg-slate-900 border border-slate-800 p-6 text-center space-y-1">
          <div className="text-xs font-semibold text-slate-300">
            {en ? "Watchlist is empty" : "Watchlist masih kosong"}
          </div>
          <div className="text-[11px] text-slate-500">
            {en
              ? "Import a CSV or JSON file with fields sha256, filename, port, remote_ip, note. At least one indicator per row is required."
              : "Impor file CSV atau JSON dengan kolom sha256, filename, port, remote_ip, note. Minimal satu indikator per baris wajib diisi."}
          </div>
        </div>
      ) : (
        <div className="rounded-md bg-slate-900/75 border border-slate-800 overflow-hidden">
          <div className="overflow-auto max-h-[420px]">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="sticky top-0 bg-slate-950 border-b border-slate-800 text-slate-400 text-[11px] uppercase">
                <tr>
                  <th className="py-2.5 px-3">{en ? "Indicators" : "Indikator"}</th>
                  <th className="py-2.5 px-3">{en ? "Note" : "Catatan"}</th>
                  <th className="py-2.5 px-3">{en ? "Source" : "Sumber"}</th>
                  <th className="py-2.5 px-3 text-right">{en ? "Action" : "Aksi"}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60">
                {entries.map((e) => (
                  <tr key={e.id} className="hover:bg-slate-800/40 align-top">
                    <td className="py-2 px-3 space-y-1 font-mono text-[11px]">
                      {e.sha256 && (
                        <div>
                          <span className="text-[9px] uppercase font-sans font-bold text-rose-300 mr-1">sha256</span>
                          <span className="text-slate-200" title={e.sha256}>
                            {truncateHash(e.sha256)}
                          </span>
                        </div>
                      )}
                      {e.filename && (
                        <div>
                          <span className="text-[9px] uppercase font-sans font-bold text-amber-300 mr-1">file</span>
                          <span className="text-slate-200 break-all">{e.filename}</span>
                        </div>
                      )}
                      {e.port != null && (
                        <div>
                          <span className="text-[9px] uppercase font-sans font-bold text-cyan-300 mr-1">port</span>
                          <span className="text-slate-200">{e.port}</span>
                        </div>
                      )}
                      {e.remoteIp && (
                        <div>
                          <span className="text-[9px] uppercase font-sans font-bold text-cyan-300 mr-1">ip</span>
                          <span className="text-slate-200">{e.remoteIp}</span>
                        </div>
                      )}
                    </td>
                    <td className="py-2 px-3 text-slate-300 max-w-[260px] break-words">{e.note || "—"}</td>
                    <td className="py-2 px-3 text-[10px] text-slate-500 font-mono">
                      <div className="break-all">{e.source || "—"}</div>
                      <div>{e.addedAt}</div>
                    </td>
                    <td className="py-2 px-3 text-right">
                      <button
                        type="button"
                        onClick={() => void handleRemove(e)}
                        disabled={removingId === e.id}
                        className="p-1.5 rounded-md bg-slate-800 hover:bg-rose-600/80 text-slate-300 hover:text-white cursor-pointer transition disabled:opacity-50"
                        title={en ? "Remove entry" : "Hapus entri"}
                      >
                        {removingId === e.id ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Trash2 className="w-3.5 h-3.5" />
                        )}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
