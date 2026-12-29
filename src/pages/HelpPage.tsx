import React, { useEffect, useState } from "react";
import { Bug, CheckCircle2, ExternalLink, RefreshCw, Sparkles } from "lucide-react";
import { getVersion } from "@tauri-apps/api/app";
import { api } from "../api";
import type { AppLanguage, UpdateCheckResult } from "../types";

const FORK_REPO_URL = "https://github.com/oneew/mydevice";

interface HelpPageProps {
  language: AppLanguage;
  onToast: (type: "success" | "error" | "info", text: string) => void;
}

export const HelpPage: React.FC<HelpPageProps> = ({ language, onToast }) => {
  const [checkingUpdate, setCheckingUpdate] = useState(false);
  const [updateInfo, setUpdateInfo] = useState<UpdateCheckResult | null>(null);
  const [appVersion, setAppVersion] = useState<string>("3.2.0");
  const isEn = language === "en";

  useEffect(() => {
    let active = true;
    getVersion()
      .then((v) => {
        if (active && v) setAppVersion(v);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const handleCheckUpdate = async () => {
    setCheckingUpdate(true);
    try {
      const res = await api.checkGithubUpdates();
      setUpdateInfo(res);
      onToast(res.hasUpdate ? "info" : "success", res.message);
    } catch (e) {
      onToast("error", String(e));
    } finally {
      setCheckingUpdate(false);
    }
  };

  const modules = isEn
    ? [
        {
          title: "Overview, Quick Diagnose & Processes",
          desc: "Monitor live CPU, RAM, GPU VRAM, disk I/O, and network activity. Use Quick Diagnose to pinpoint slowdowns and manage grouped multi-process apps cleanly.",
        },
        {
          title: "Storage, File Lock Hunter & Apps",
          desc: "Preview and clean temporary and developer caches safely, inspect disk usage with a treemap, detect BLAKE3 duplicates, find locked files, and review installed apps.",
        },
        {
          title: "Security Center, DNS & Hosts Shield",
          desc: "Audit Defender, Firewall, UAC, BitLocker, SmartScreen, and RDP. Track camera and microphone access, manage firewall blocks, benchmark DNS, and inspect the hosts file.",
        },
        {
          title: "Hardware Health & Evidence Workbench",
          desc: "Inspect battery wear, S.M.A.R.T. health, RAM slots, and stability logs with screenshot privacy masking. Generate hashed Evidence Packs, baselines, hardening checks, and audit trails.",
        },
      ]
    : [
        {
          title: "Overview, Diagnosa Cepat & Proses",
          desc: "Pantau CPU, RAM, GPU VRAM, disk I/O, dan jaringan secara langsung. Gunakan Diagnosa Cepat untuk melacak penyebab lambat dan kelola aplikasi multi-proses secara rapi.",
        },
        {
          title: "Storage, Pengunci File & Aplikasi",
          desc: "Tinjau dan bersihkan cache sementara serta developer secara aman, lihat penggunaan disk via treemap, cari duplikat BLAKE3, lacak file terkunci, dan kelola aplikasi terpasang.",
        },
        {
          title: "Pusat Keamanan, DNS & Hosts Shield",
          desc: "Audit Defender, Firewall, UAC, BitLocker, SmartScreen, dan RDP. Pantau akses kamera/mikrofon, kelola blokir firewall, uji DNS, dan periksa file hosts.",
        },
        {
          title: "Kesehatan Hardware & Bukti / Baseline",
          desc: "Periksa kondisi baterai, S.M.A.R.T., slot RAM, dan stabilitas sistem dengan sensor privasi screenshot. Buat Paket Bukti ber-hash, baseline, checklist pengerasan, dan jejak audit.",
        },
      ];

  const glossary = isEn
    ? [
        ["Grouped App vs PID", "Modern browsers run 15–30 PIDs at once. Grouped mode lets you close the entire app cleanly instead of stopping only one background tab."],
        ["File Lock Hunter", "Uses native Windows Restart Manager (rstrtmgr.dll) to identify which process holds a lock on a file or folder."],
        ["DNS Switcher & Hosts Shield", "Benchmarks DNS latency across Cloudflare, AdGuard, and Quad9 while checking the Windows hosts file for suspicious redirects."],
        ["Wake-Lock Detective", "Reads powercfg /requests entries to show which app or driver prevents the system from sleeping."],
        ["Screenshot Mode", "Masks sensitive hardware identifiers (serial number, IP, MAC, host and user names) before copying or exporting reports."],
        ["Administrator Mode", "Required only for system-wide actions such as BitLocker status, Windows Temp cleanup, raw SMART details, DNS switching, and Firewall rules."],
      ]
    : [
        ["Grup Aplikasi vs PID", "Browser modern menjalankan 15–30 PID sekaligus. Mode grup menutup seluruh jendela aplikasi sekaligus, bukan hanya satu tab."],
        ["Pengunci File (File Lock Hunter)", "Memakai Windows Restart Manager (rstrtmgr.dll) untuk mengetahui proses mana yang mengunci sebuah file atau folder."],
        ["DNS Switcher & Hosts Shield", "Menguji latensi DNS (Cloudflare, AdGuard, Quad9) dan memeriksa file hosts Windows dari pengalihan domain mencurigakan."],
        ["Detektif Wake-Lock", "Memeriksa daftar powercfg /requests untuk mengetahui aplikasi atau driver yang menahan laptop gagal tidur."],
        ["Mode Screenshot", "Menyensor identitas sensitif (serial, IP, MAC, hostname, username) sebelum menyalin atau mengekspor laporan."],
        ["Mode Administrator", "Hanya diperlukan untuk aksi sistem seperti status BitLocker, pembersihan Windows Temp, SMART mentah, ganti DNS, dan aturan Firewall."],
      ];

  const shortcuts = [
    ["Ctrl + K", isEn ? "Open Command Palette" : "Buka Command Palette"],
    ["Ctrl + Shift + M", isEn ? "Show or hide SandiDesk globally" : "Tampilkan / sembunyikan SandiDesk"],
    ["Esc", isEn ? "Close modal or palette" : "Tutup modal atau palette"],
  ];

  return (
    <div className="space-y-6 pb-8">
      <header className="flex flex-wrap items-end justify-between gap-4 pb-5 border-b border-slate-800">
        <div className="space-y-1">
          <h1 className="text-xl font-semibold text-slate-50 tracking-tight">
            {isEn ? "Help & Guide" : "Bantuan & Panduan"}
          </h1>
          <p className="text-xs text-slate-400">
            {isEn
              ? "Overview of modules, keyboard shortcuts, and key terminology"
              : "Ringkasan modul, shortcut keyboard, dan istilah penting SandiDesk"}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleCheckUpdate}
            disabled={checkingUpdate}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold text-slate-950 hover:opacity-90 disabled:opacity-50 cursor-pointer transition-opacity whitespace-nowrap"
            style={{ backgroundColor: "var(--accent-hex)" }}
          >
            <RefreshCw className={`w-3.5 h-3.5 ${checkingUpdate ? "animate-spin" : ""}`} />
            {isEn ? "Check updates" : "Cek pembaruan"}
          </button>
          <button
            type="button"
            onClick={() =>
              api.openExternalUrl(FORK_REPO_URL).catch((e) => onToast("error", String(e)))
            }
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-800 text-xs font-medium text-slate-200 cursor-pointer transition-colors whitespace-nowrap"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            GitHub
          </button>
        </div>
      </header>

      {updateInfo && (
        <div className="surface-card p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2.5">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            <div>
              <div className="font-medium text-slate-100">{updateInfo.message}</div>
              <div className="text-slate-400 text-[11px] font-mono tabular-nums mt-0.5">
                v{updateInfo.currentVersion} · {isEn ? "Latest" : "Terbaru"} v{updateInfo.latestVersion}
              </div>
            </div>
          </div>
          {updateInfo.releaseUrl && (
            <button
              type="button"
              onClick={() =>
                api.openExternalUrl(updateInfo.releaseUrl).catch((e) => onToast("error", String(e)))
              }
              className="text-xs font-medium hover:underline cursor-pointer whitespace-nowrap"
              style={{ color: "var(--accent-hex)" }}
            >
              {isEn ? "Open Releases →" : "Buka Releases →"}
            </button>
          )}
        </div>
      )}

      <section className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {modules.map((m, idx) => (
          <div key={m.title} className="surface-card p-5 space-y-2">
            <h2 className="text-sm font-semibold text-slate-100">
              <span className="font-mono text-slate-500 font-normal mr-2">0{idx + 1}.</span>
              {m.title}
            </h2>
            <p className="text-xs text-slate-400 leading-relaxed">{m.desc}</p>
          </div>
        ))}
      </section>

      <section className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="surface-card p-5 space-y-3">
          <h2 className="text-sm font-semibold text-slate-100">
            {isEn ? "Keyboard Shortcuts" : "Shortcut Keyboard"}
          </h2>
          <div className="divide-y divide-slate-800/80 text-xs">
            {shortcuts.map(([key, desc]) => (
              <div key={key} className="py-3 first:pt-1 flex items-center justify-between gap-4">
                <span className="text-slate-300">{desc}</span>
                <kbd className="px-2 py-0.5 rounded-md bg-slate-950 border border-slate-800 font-mono text-[11px] text-slate-200 shrink-0 whitespace-nowrap">
                  {key}
                </kbd>
              </div>
            ))}
          </div>
        </div>

        <div className="surface-card p-5 space-y-3">
          <h2 className="text-sm font-semibold text-slate-100">
            {isEn ? "Glossary & FAQ" : "Kamus Istilah & FAQ"}
          </h2>
          <dl className="divide-y divide-slate-800/80 text-xs">
            {glossary.map(([term, exp]) => (
              <div key={term} className="py-3 first:pt-1">
                <dt className="font-medium text-slate-100">{term}</dt>
                <dd className="text-slate-400 mt-0.5 leading-relaxed">{exp}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      <footer className="pt-4 border-t border-slate-800 flex flex-wrap items-center justify-between gap-4 text-xs">
        <div className="flex items-center gap-3">
          <img src="/logo.png" alt="SandiDesk" className="w-7 h-7 object-contain" />
          <div>
            <div className="font-medium text-slate-100">
              SandiDesk v{appVersion} ·{" "}
              <span className="text-slate-400 font-normal">
                {isEn
                  ? "private fork of MyDevice (MIT)"
                  : "fork pribadi MyDevice (MIT)"}
              </span>
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5">
              Rust &amp; Tauri v2 · 100% {isEn ? "local, zero telemetry" : "lokal, tanpa telemetri"}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() =>
              api.openExternalUrl(`${FORK_REPO_URL}/issues`).catch((e) => onToast("error", String(e)))
            }
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-200 cursor-pointer transition-colors whitespace-nowrap"
          >
            <Bug className="w-3.5 h-3.5 text-rose-400" />
            {isEn ? "Report issue" : "Laporkan bug"}
          </button>
          <button
            type="button"
            onClick={() =>
              api.openExternalUrl(`${FORK_REPO_URL}/issues`).catch((e) => onToast("error", String(e)))
            }
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-200 cursor-pointer transition-colors whitespace-nowrap"
          >
            <Sparkles className="w-3.5 h-3.5 text-amber-400" />
            {isEn ? "Request feature" : "Usulkan fitur"}
          </button>
        </div>
      </footer>
    </div>
  );
};
