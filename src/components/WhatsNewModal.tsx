import React, { useEffect } from "react";
import { openUrl } from "@tauri-apps/plugin-opener";
import { CheckCircle2, ExternalLink, Sparkles, X } from "lucide-react";
import type { AppLanguage } from "../types";

interface WhatsNewModalProps {
  open: boolean;
  version: string;
  customNotes?: string;
  language: AppLanguage;
  onClose: () => void;
}

export const WhatsNewModal: React.FC<WhatsNewModalProps> = ({
  open,
  version,
  customNotes,
  language,
  onClose,
}) => {
  const en = language === "en";

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  const trimmedNotes = (customNotes ?? "").trim();
  const parsedNoteLines = trimmedNotes
    ? trimmedNotes
        .split(/\r?\n/)
        .map((line) => line.replace(/^[-*#]+\s*/, "").trim())
        .filter((line) => line.length > 0 && !line.startsWith("["))
    : [];

  const defaultHighlights = en
    ? [
        {
          title: "Meja Kerja Sandiman (Evidence & Audit)",
          desc: "Evidence Pack (HTML + JSON + manifest SHA-256), Baseline & Drift, Audit Trail JSONL bulanan, serta Incident Report gabungan dalam satu klik.",
        },
        {
          title: "Hardening Checklist",
          desc: "Audit UAC, Defender, Firewall, BitLocker, Secure Boot, TPM, SMBv1, RDP-NLA, autorun, SmartScreen, dan lainnya dengan skor + perbaikan registry aman & reversibel.",
        },
        {
          title: "Custom Alert Rules + Riwayat Alert",
          desc: "Aturan alert lokal untuk metrik ringan maupun perubahan proses/port/hosts/startup/drift baseline, lengkap dengan riwayat 500 kejadian terakhir.",
        },
        {
          title: "Watchlist IOC Lokal",
          desc: "Impor IOC (SHA-256, nama file, port, IP, catatan) dari CSV/JSON lalu cocokkan saat scan proses, file, dan koneksi jaringan.",
        },
        {
          title: "Scan Folder, Backup/Restore & Riwayat USB",
          desc: "Snapshot integritas folder + diff file baru/diubah/dihapus, backup/restore data lokal SandiDesk, dan riwayat perangkat USB manual (read-only).",
        },
        {
          title: "Status & Tanda Tangan Startup",
          desc: "Item startup nonaktif tetap tampil, status enabled + verifikasi Authenticode + publisher ditampilkan di tabel dan ekspor CSV.",
        },
      ]
    : [
        {
          title: "Meja Kerja Sandiman (Bukti & Audit)",
          desc: "Paket Bukti (HTML + JSON + manifest SHA-256), Baseline & Perubahan, Jejak Audit JSONL bulanan, serta Incident Report gabungan dalam satu klik.",
        },
        {
          title: "Hardening Checklist",
          desc: "Audit UAC, Defender, Firewall, BitLocker, Secure Boot, TPM, SMBv1, RDP-NLA, autorun, SmartScreen, dan lainnya lengkap dengan skor + perbaikan registry aman & reversibel.",
        },
        {
          title: "Aturan Alert Kustom + Riwayat Alert",
          desc: "Aturan alert lokal untuk metrik ringan maupun perubahan proses/port/hosts/startup/drift baseline, lengkap dengan riwayat 500 kejadian terakhir.",
        },
        {
          title: "Watchlist IOC Lokal",
          desc: "Impor IOC (SHA-256, nama file, port, IP, catatan) dari CSV/JSON lalu cocokkan saat scan proses, file, dan koneksi jaringan.",
        },
        {
          title: "Pindai Folder, Backup/Restore & Riwayat USB",
          desc: "Snapshot integritas folder + diff file baru/diubah/dihapus, backup/restore data lokal SandiDesk, dan riwayat perangkat USB manual (read-only).",
        },
        {
          title: "Status & Tanda Tangan Startup",
          desc: "Item startup nonaktif tetap tampil, status enabled + verifikasi Authenticode + publisher ditampilkan di tabel dan ekspor CSV.",
        },
      ];

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/75 flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg rounded-lg bg-slate-900 border border-slate-700 shadow-md overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-4 bg-slate-900 border-b border-slate-800 flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-md bg-cyan-500/15 border border-cyan-500/35 flex items-center justify-center shrink-0">
              <Sparkles className="w-5 h-5 text-cyan-400" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-100">
                {en
                  ? `Welcome to SandiDesk v${version}`
                  : `Selamat Datang di SandiDesk v${version}`}
              </h3>
              <p className="text-[11px] text-slate-400 mt-0.5">
                {en
                  ? "Here is a quick summary of what changed in this update."
                  : "Ringkasan perubahan terbaru yang baru saja terpasang."}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="p-1.5 rounded-md hover:bg-slate-800 text-slate-400 hover:text-slate-100 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="px-5 py-4 max-h-80 overflow-y-auto space-y-2.5">
          {parsedNoteLines.length > 0
            ? parsedNoteLines.slice(0, 18).map((line, i) => (
                <div
                  key={i}
                  className="flex items-start gap-2.5 text-xs text-slate-200 leading-relaxed"
                >
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
                  <span>{line}</span>
                </div>
              ))
            : defaultHighlights.map((item, i) => (
                <div
                  key={i}
                  className="rounded-md bg-slate-950/70 border border-slate-800 p-3 flex items-start gap-2.5"
                >
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                  <div className="text-xs">
                    <div className="font-semibold text-slate-100">{item.title}</div>
                    <p className="text-[11px] text-slate-400 mt-0.5 leading-snug">{item.desc}</p>
                  </div>
                </div>
              ))}
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 border-t border-slate-800 bg-slate-950/50 flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={() =>
              openUrl("https://github.com/oneew/mydevice/releases").catch(() => {})
            }
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-medium text-slate-200 cursor-pointer transition"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            {en ? "View on GitHub" : "Lihat di GitHub"}
          </button>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 rounded-md bg-blue-600 hover:bg-blue-500 text-xs font-semibold text-white cursor-pointer transition"
          >
            {en ? "Got it" : "Tutup"}
          </button>
        </div>
      </div>
    </div>
  );
};
