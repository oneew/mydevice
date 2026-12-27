import React, { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  FileMinus,
  FilePlus,
  FileText,
  FolderOpen,
  GitCompare,
  Loader2,
  RefreshCw,
  Trash2,
  X,
} from "lucide-react";
import { api } from "../../api";
import type { FolderChange, FolderDiffReport, FolderSnapshotSummary } from "../../types";
import { formatBytes } from "../../utils/format";
import { BTN_PRIMARY, BTN_SECONDARY, CARD_CLS, errText } from "./shared";

interface FolderPanelProps {
  en: boolean;
  onToast: (type: "success" | "error" | "info", text: string) => void;
}

function shortSha(sha: string): string {
  return sha ? `${sha.slice(0, 12)}…` : "—";
}

function formatTime(ts: string): string {
  if (!ts) return "—";
  return ts.replace("T", " ").replace(/\.\d+Z$/, "Z").replace(/Z$/, " UTC");
}

export const FolderPanel: React.FC<FolderPanelProps> = ({ en, onToast }) => {
  const [snapshots, setSnapshots] = useState<FolderSnapshotSummary[]>([]);
  const [loading, setLoading] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [diffingId, setDiffingId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [diff, setDiff] = useState<FolderDiffReport | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setSnapshots(await api.listFolderSnapshots());
    } catch (e) {
      onToast(
        "error",
        `${en ? "Failed to load folder snapshots" : "Gagal memuat snapshot folder"}: ${errText(e)}`
      );
    } finally {
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [en, onToast]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleScan = async () => {
    if (scanning) return;
    try {
      const path = await api.pickFolder(
        undefined,
        en ? "Select Folder to Snapshot" : "Pilih Folder untuk Snapshot"
      );
      if (!path) return;
      setScanning(true);
      const snap = await api.scanFolderSnapshot(path);
      onToast(
        "success",
        en
          ? `Snapshot saved: ${snap.fileCount} files (${snap.hashed} hashed, ${formatBytes(snap.totalBytes)}).`
          : `Snapshot disimpan: ${snap.fileCount} file (${snap.hashed} di-hash, ${formatBytes(snap.totalBytes)}).`
      );
      await load();
    } catch (e) {
      onToast(
        "error",
        `${en ? "Failed to scan folder" : "Gagal memindai folder"}: ${errText(e)}`
      );
    } finally {
      setScanning(false);
    }
  };

  const handleDiff = async (id: string) => {
    if (diffingId) return;
    setDiffingId(id);
    try {
      const report = await api.diffFolderSnapshot(id);
      setDiff(report);
      const total = report.added.length + report.modified.length + report.removed.length;
      onToast(
        total === 0 ? "success" : "info",
        total === 0
          ? en
            ? "No changes detected since the snapshot."
            : "Tidak ada perubahan sejak snapshot."
          : en
          ? `${total} change(s): ${report.added.length} added, ${report.modified.length} modified, ${report.removed.length} removed.`
          : `${total} perubahan: ${report.added.length} baru, ${report.modified.length} diubah, ${report.removed.length} dihapus.`
      );
    } catch (e) {
      onToast(
        "error",
        `${en ? "Failed to compare folder" : "Gagal membandingkan folder"}: ${errText(e)}`
      );
    } finally {
      setDiffingId(null);
    }
  };

  const handleDelete = async (snap: FolderSnapshotSummary) => {
    if (deletingId) return;
    const ok = window.confirm(
      en
        ? `Delete the snapshot for "${snap.path}"? Folder files are not touched.`
        : `Hapus snapshot untuk "${snap.path}"? File di folder tidak disentuh.`
    );
    if (!ok) return;
    setDeletingId(snap.id);
    try {
      await api.deleteFolderSnapshot(snap.id);
      if (diff?.snapshotId === snap.id) setDiff(null);
      onToast("success", en ? "Folder snapshot deleted." : "Snapshot folder dihapus.");
      await load();
    } catch (e) {
      onToast(
        "error",
        `${en ? "Failed to delete snapshot" : "Gagal menghapus snapshot"}: ${errText(e)}`
      );
    } finally {
      setDeletingId(null);
    }
  };

  const changeGroup = (
    title: string,
    icon: React.ReactNode,
    tone: string,
    items: FolderChange[],
    showBefore: boolean
  ) => {
    if (items.length === 0) return null;
    return (
      <div className="space-y-1.5">
        <div className={`text-[11px] font-semibold uppercase tracking-wide ${tone}`}>
          {title} ({items.length})
        </div>
        <div className="rounded-md bg-slate-950/60 border border-slate-800 divide-y divide-slate-800/70">
          {items.map((c) => (
            <div key={c.relPath} className="px-3 py-2 text-[11px] space-y-0.5">
              <div className="flex items-center gap-2 text-slate-200">
                {icon}
                <span className="font-mono break-all">{c.relPath}</span>
                <span className="ml-auto text-slate-500 shrink-0">
                  {formatBytes(showBefore ? c.sizeAfter : c.sizeBefore)}
                </span>
              </div>
              <div className="font-mono text-[10px] text-slate-500 flex flex-wrap gap-x-2">
                {c.beforeSha256 && <span>sebelum: {shortSha(c.beforeSha256)}</span>}
                {c.afterSha256 && <span>sesudah: {shortSha(c.afterSha256)}</span>}
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-4">
      <div className={CARD_CLS}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1 max-w-2xl">
            <div className="flex items-center gap-2">
              <FolderOpen className="w-4 h-4 text-cyan-400" />
              <h3 className="text-sm font-semibold text-slate-100">
                {en ? "Folder Integrity Snapshot" : "Snapshot Integritas Folder"}
              </h3>
            </div>
            <p className="text-xs text-slate-400">
              {en
                ? "Pick a folder and SandiDesk records the SHA-256 hash of every file inside it (recursive, symlinks skipped, max 5,000 files, 64 MB per file). Run Compare Now later to see files that were added, modified, or removed. Snapshots are stored locally and are not added to the IOC watchlist."
                : "Pilih folder dan SandiDesk mencatat hash SHA-256 setiap file di dalamnya (rekursif, symlink dilewati, maks 5.000 file, 64 MB per file). Jalankan Bandingkan Sekarang nanti untuk melihat file yang bertambah, berubah, atau hilang. Snapshot disimpan lokal dan tidak dimasukkan ke watchlist IOC."}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button type="button" onClick={() => void load()} disabled={loading} className={BTN_SECONDARY}>
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
              {en ? "Reload" : "Muat Ulang"}
            </button>
            <button type="button" onClick={() => void handleScan()} disabled={scanning} className={BTN_PRIMARY}>
              {scanning ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <FolderOpen className="w-3.5 h-3.5" />}
              {scanning
                ? en
                  ? "Scanning..."
                  : "Memindai..."
                : en
                ? "Scan Folder"
                : "Pindai Folder"}
            </button>
          </div>
        </div>
        <div className="mt-2 text-[10px] text-slate-500">
          {en
            ? "Storage: %LOCALAPPDATA%\\SandiDesk\\folders\\snapshots.json. Re-scanning the same folder replaces its snapshot; comparing only reads and never modifies your files."
            : "Lokasi: %LOCALAPPDATA%\\SandiDesk\\folders\\snapshots.json. Memindai ulang folder yang sama akan mengganti snapshot-nya; membandingkan hanya membaca dan tidak mengubah file Anda."}
        </div>
      </div>

      {diff && (
        <div className={CARD_CLS}>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <GitCompare className="w-4 h-4 text-cyan-400" />
                <h3 className="text-sm font-semibold text-slate-100">
                  {en ? "Comparison Result" : "Hasil Perbandingan"}: {diff.label}
                </h3>
              </div>
              <div className="text-[11px] text-slate-400 font-mono break-all">{diff.path}</div>
              <div className="text-[10px] text-slate-500">
                {en ? "Compared at" : "Dibandingkan"}: {formatTime(diff.comparedAt)} &middot;{" "}
                {en ? "files scanned" : "file dipindai"}: {diff.filesScanned} &middot;{" "}
                {en ? "unchanged" : "tidak berubah"}: {diff.unchanged}
              </div>
            </div>
            <button
              type="button"
              onClick={() => setDiff(null)}
              className="p-1.5 rounded-md bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer"
              title={en ? "Close" : "Tutup"}
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          {diff.warnings.length > 0 && (
            <div className="mt-3 rounded-md bg-amber-500/10 border border-amber-500/30 px-3 py-2 text-[11px] text-amber-200 space-y-1">
              {diff.warnings.map((w, i) => (
                <div key={i} className="flex items-start gap-1.5">
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                  <span>{w}</span>
                </div>
              ))}
            </div>
          )}

          {diff.added.length + diff.modified.length + diff.removed.length === 0 ? (
            <div className="mt-3 flex items-center gap-2 rounded-md bg-emerald-500/10 border border-emerald-500/25 px-3 py-2.5 text-xs text-emerald-300">
              <CheckCircle2 className="w-4 h-4" />
              {en
                ? "No changes — folder contents match the snapshot."
                : "Tidak ada perubahan — isi folder sama dengan snapshot."}
            </div>
          ) : (
            <div className="mt-3 space-y-3">
              {changeGroup(
                en ? "Added" : "Baru",
                <FilePlus className="w-3.5 h-3.5 text-emerald-400 shrink-0" />,
                "text-emerald-300",
                diff.added,
                false
              )}
              {changeGroup(
                en ? "Modified" : "Diubah",
                <FileText className="w-3.5 h-3.5 text-amber-400 shrink-0" />,
                "text-amber-300",
                diff.modified,
                true
              )}
              {changeGroup(
                en ? "Removed" : "Dihapus",
                <FileMinus className="w-3.5 h-3.5 text-rose-400 shrink-0" />,
                "text-rose-300",
                diff.removed,
                false
              )}
            </div>
          )}
        </div>
      )}

      {loading && snapshots.length === 0 ? (
        <div className="rounded-md bg-slate-900 border border-slate-800 p-5 flex items-center justify-center gap-2 text-xs text-slate-400">
          <Loader2 className="w-4 h-4 animate-spin" />
          {en ? "Loading folder snapshots..." : "Memuat snapshot folder..."}
        </div>
      ) : snapshots.length === 0 ? (
        <div className="rounded-md bg-slate-900 border border-slate-800 p-6 text-center space-y-2">
          <FolderOpen className="w-6 h-6 text-slate-600 mx-auto" />
          <div className="text-xs text-slate-300 font-medium">
            {en ? "No folder snapshots yet" : "Belum ada snapshot folder"}
          </div>
          <div className="text-[11px] text-slate-500">
            {en
              ? "Click Scan Folder above and choose a folder (for example Documents) to record its file hashes."
              : "Klik Pindai Folder di atas dan pilih folder (misalnya Documents) untuk mencatat hash filenya."}
          </div>
        </div>
      ) : (
        <div className="space-y-2.5">
          {snapshots.map((s) => {
            const busy = diffingId === s.id;
            return (
              <div key={s.id} className={CARD_CLS}>
                <div className="flex flex-wrap items-start gap-3">
                  <div className="flex-1 min-w-[240px] space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-semibold text-slate-100">{s.label}</span>
                      {s.truncated && (
                        <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-amber-500/15 border border-amber-500/30 text-amber-300">
                          {en ? "Truncated" : "Dipotong"}
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-slate-400 font-mono break-all">{s.path}</div>
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-400">
                      <span>
                        {s.fileCount} {en ? "files" : "file"} &middot; {s.hashed} {en ? "hashed" : "di-hash"} &middot;{" "}
                        {formatBytes(s.totalBytes)}
                      </span>
                      <span className="text-slate-500">
                        {en ? "Snapshot" : "Snapshot"}: {formatTime(s.scannedAt)}
                      </span>
                    </div>
                    {(s.skippedLarge > 0 || s.skippedUnreadable > 0) && (
                      <div className="text-[10px] text-amber-300/90">
                        {s.skippedLarge > 0 &&
                          (en
                            ? `${s.skippedLarge} file > 64 MB not hashed. `
                            : `${s.skippedLarge} file > 64 MB tidak di-hash. `)}
                        {s.skippedUnreadable > 0 &&
                          (en
                            ? `${s.skippedUnreadable} file unreadable.`
                            : `${s.skippedUnreadable} file tidak terbaca.`)}
                      </div>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void handleDiff(s.id)}
                      disabled={diffingId !== null}
                      className={BTN_SECONDARY}
                    >
                      {busy ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <GitCompare className="w-3.5 h-3.5" />
                      )}
                      {busy
                        ? en
                          ? "Comparing..."
                          : "Membandingkan..."
                        : en
                        ? "Compare Now"
                        : "Bandingkan Sekarang"}
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDelete(s)}
                      disabled={deletingId !== null}
                      className="p-2 rounded-md bg-slate-900 hover:bg-rose-600/70 disabled:opacity-50 border border-slate-700 text-slate-300 hover:text-white cursor-pointer transition"
                      title={en ? "Delete snapshot" : "Hapus snapshot"}
                    >
                      {deletingId === s.id ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Trash2 className="w-3.5 h-3.5" />
                      )}
                    </button>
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
