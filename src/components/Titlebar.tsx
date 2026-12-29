import React, { useEffect, useRef, useState } from "react";
import { getCurrentWebviewWindow } from "@tauri-apps/api/webviewWindow";
import {
  Bell,
  CheckCheck,
  Copy,
  Flame,
  Globe,
  Minus,
  Moon,
  Search,
  ShieldAlert,
  ShieldCheck,
  Square,
  Sun,
  Trash2,
  X,
} from "lucide-react";
import type { AlertHistoryItem, AppLanguage } from "../types";
import { t } from "../utils/i18n";

interface TitlebarProps {
  language: AppLanguage;
  onToggleLanguage: () => void;
  lightMode: boolean;
  onToggleLightMode: () => void;
  focusMode: boolean;
  onToggleFocusMode: () => void;
  watchdogEnabled: boolean;
  activeBoostApp?: string | null;
  alertHistory?: AlertHistoryItem[];
  unreadAlertCount?: number;
  onMarkAlertsRead?: () => void;
  onClearAlerts?: () => void;
  onOpenActiveShield?: () => void;
  onOpenCommandPalette: () => void;
}

export const Titlebar: React.FC<TitlebarProps> = React.memo(
  ({
    language,
    onToggleLanguage,
    lightMode,
    onToggleLightMode,
    focusMode,
    onToggleFocusMode,
    watchdogEnabled,
    activeBoostApp,
    alertHistory = [],
    unreadAlertCount = 0,
    onMarkAlertsRead,
    onClearAlerts,
    onOpenActiveShield,
    onOpenCommandPalette,
  }) => {
    const en = language === "en";
    const [maximized, setMaximized] = useState(false);
    const [alertsOpen, setAlertsOpen] = useState(false);
    const popoverRef = useRef<HTMLDivElement | null>(null);

    useEffect(() => {
      const win = getCurrentWebviewWindow();
      win.isMaximized().then(setMaximized).catch(() => {});
      const unlistenPromise = win.onResized(async () => {
        try {
          setMaximized(await win.isMaximized());
        } catch {
          // ignore
        }
      });
      return () => {
        unlistenPromise.then((fn) => fn()).catch(() => {});
      };
    }, []);

    useEffect(() => {
      if (!alertsOpen) return;
      const onDown = (e: MouseEvent) => {
        if (popoverRef.current && !popoverRef.current.contains(e.target as Node)) {
          setAlertsOpen(false);
        }
      };
      const onKey = (e: KeyboardEvent) => {
        if (e.key === "Escape") setAlertsOpen(false);
      };
      window.addEventListener("mousedown", onDown);
      window.addEventListener("keydown", onKey);
      return () => {
        window.removeEventListener("mousedown", onDown);
        window.removeEventListener("keydown", onKey);
      };
    }, [alertsOpen]);

    const handleMinimize = () => getCurrentWebviewWindow().minimize().catch(() => {});
    const handleMaximize = async () => {
      const win = getCurrentWebviewWindow();
      await win.toggleMaximize().catch(() => {});
      setMaximized(await win.isMaximized().catch(() => false));
    };
    const handleClose = () => getCurrentWebviewWindow().close().catch(() => {});

    return (
      <header
        data-tauri-drag-region
        className="h-12 shrink-0 bg-slate-900 border-b border-slate-800 flex items-center justify-between gap-8 px-4 select-none relative z-40"
      >
        {/* Zone 1: Clean single-line brand wordmark */}
        <div data-tauri-drag-region className="flex items-center gap-2.5 shrink-0">
          <img
            src="/logo.png"
            alt="SandiDesk"
            className="w-5 h-5 object-contain pointer-events-none"
          />
          <span
            data-tauri-drag-region
            className="text-sm font-semibold text-slate-50 tracking-tight whitespace-nowrap shrink-0"
          >
            SandiDesk
          </span>
        </div>

        {/* Zone 2: Minimal centered command search */}
        <button
          type="button"
          onClick={onOpenCommandPalette}
          className="hidden md:flex items-center justify-between gap-3 px-3.5 py-1.5 rounded-lg bg-slate-950/70 hover:bg-slate-800/70 border border-slate-800 text-xs text-slate-400 hover:text-slate-200 transition-colors duration-150 cursor-pointer w-full max-w-sm min-w-0"
        >
          <span className="flex items-center gap-2 truncate">
            <Search className="w-3.5 h-3.5 shrink-0 text-slate-500" />
            <span className="truncate">{t(language, "searchPlaceholder")}</span>
          </span>
          <kbd className="text-[10px] font-mono text-slate-500 shrink-0 whitespace-nowrap">
            Ctrl+K
          </kbd>
        </button>

        {/* Zone 3: Quiet utility controls */}
        <div className="flex items-center gap-1 shrink-0">
          {activeBoostApp && (
            <span className="hidden lg:inline text-[11px] font-medium text-amber-400 mr-2 whitespace-nowrap">
              Boost: {activeBoostApp}
            </span>
          )}

          <div className="relative" ref={popoverRef}>
            <button
              type="button"
              onClick={() => setAlertsOpen((v) => !v)}
              aria-label={en ? "Alert History" : "Riwayat Peringatan"}
              title={en ? "Alert History" : "Riwayat Peringatan"}
              className={`relative flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors duration-150 cursor-pointer whitespace-nowrap shrink-0 ${
                alertsOpen
                  ? "bg-slate-800 text-slate-100"
                  : "text-slate-400 hover:text-slate-100 hover:bg-slate-800/60"
              }`}
            >
              <Bell className="w-4 h-4" />
              {unreadAlertCount > 0 && (
                <span className="text-[11px] font-semibold font-mono tabular-nums text-rose-400">
                  {unreadAlertCount > 99 ? "99+" : unreadAlertCount}
                </span>
              )}
            </button>

            {alertsOpen && (
              <div className="absolute right-0 mt-2 w-80 sm:w-96 rounded-xl bg-slate-900 border border-slate-800 shadow-lg overflow-hidden z-50">
                <div className="px-4 py-3 border-b border-slate-800 flex items-center justify-between gap-2">
                  <div className="text-xs font-semibold text-slate-100">
                    {en ? "Alert Center" : "Pusat Peringatan"}
                    {alertHistory.length > 0 && (
                      <span className="ml-1.5 font-mono text-slate-500 font-normal">
                        {alertHistory.length}
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-1">
                    {unreadAlertCount > 0 && (
                      <button
                        type="button"
                        onClick={() => onMarkAlertsRead?.()}
                        className="px-2 py-1 rounded-md hover:bg-slate-800 text-[11px] text-slate-300 flex items-center gap-1 cursor-pointer transition-colors"
                      >
                        <CheckCheck className="w-3.5 h-3.5" />
                        {en ? "Read" : "Dibaca"}
                      </button>
                    )}
                    {alertHistory.length > 0 && (
                      <button
                        type="button"
                        onClick={() => onClearAlerts?.()}
                        aria-label={en ? "Clear history" : "Bersihkan riwayat"}
                        className="p-1.5 rounded-md hover:bg-slate-800 text-slate-400 hover:text-rose-400 cursor-pointer transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                <div className="max-h-72 overflow-y-auto divide-y divide-slate-800/80">
                  {alertHistory.length === 0 ? (
                    <div className="px-6 py-8 text-center text-xs text-slate-400 space-y-1.5">
                      <ShieldCheck className="w-5 h-5 text-emerald-400 mx-auto" />
                      <div className="font-medium text-slate-200">
                        {en ? "No recent alerts" : "Belum ada peringatan"}
                      </div>
                      <p className="text-[11px] text-slate-500">
                        {en
                          ? "Active Shield and system alerts will appear here."
                          : "Peringatan Active Shield & sistem akan dicatat di sini."}
                      </p>
                    </div>
                  ) : (
                    alertHistory.slice(0, 20).map((item) => (
                      <div
                        key={item.id}
                        className={`px-4 py-3 text-xs ${!item.read ? "bg-slate-800/30" : ""}`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0">
                            {item.severity === "high" ? (
                              <ShieldAlert className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                            ) : item.severity === "warning" ? (
                              <ShieldAlert className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                            ) : (
                              <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                            )}
                            <span className="font-medium text-slate-100 truncate">
                              {item.title}
                            </span>
                          </div>
                          <span className="text-[10px] font-mono tabular-nums text-slate-500 shrink-0">
                            {item.time}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-400 mt-1 break-words leading-relaxed">
                          {item.detail}
                        </p>
                      </div>
                    ))
                  )}
                </div>

                <div className="px-4 py-2.5 border-t border-slate-800 flex items-center justify-between text-[11px]">
                  <span className="text-slate-500">
                    {watchdogEnabled
                      ? en
                        ? "Active Shield on"
                        : "Active Shield aktif"
                      : en
                      ? "Active Shield paused"
                      : "Active Shield dijeda"}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setAlertsOpen(false);
                      onOpenActiveShield?.();
                    }}
                    className="font-medium hover:underline cursor-pointer"
                    style={{ color: "var(--accent-hex)" }}
                  >
                    {en ? "Open Shield →" : "Buka Shield →"}
                  </button>
                </div>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={onToggleFocusMode}
            title={
              en
                ? "Focus Mode: Best Performance + Mini HUD + mute non-critical alerts"
                : "Focus Mode: Performa Maks + Mini HUD + senyapkan alert non-kritis"
            }
            aria-label={t(language, "focusMode")}
            aria-pressed={focusMode}
            className={`p-1.5 rounded-lg transition-colors duration-150 cursor-pointer ${
              focusMode
                ? "text-amber-400 bg-amber-500/10"
                : "text-slate-400 hover:text-slate-100 hover:bg-slate-800/60"
            }`}
          >
            <Flame className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={onToggleLightMode}
            title={
              lightMode
                ? en
                  ? "Switch to Dark Mode"
                  : "Ganti ke Mode Gelap"
                : en
                ? "Switch to Light Mode"
                : "Ganti ke Mode Terang"
            }
            aria-label={
              lightMode
                ? en
                  ? "Switch to Dark Mode"
                  : "Ganti ke Mode Gelap"
                : en
                ? "Switch to Light Mode"
                : "Ganti ke Mode Terang"
            }
            aria-pressed={lightMode}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-100 hover:bg-slate-800/60 transition-colors duration-150 cursor-pointer"
          >
            {lightMode ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
          </button>

          <button
            type="button"
            onClick={onToggleLanguage}
            title="Ganti Bahasa / Switch Language (ID / EN)"
            className="flex items-center gap-1 px-2 py-1.5 rounded-lg text-[11px] font-semibold text-slate-400 hover:text-slate-100 hover:bg-slate-800/60 transition-colors duration-150 cursor-pointer whitespace-nowrap shrink-0"
          >
            <Globe className="w-3.5 h-3.5" />
            {language.toUpperCase()}
          </button>

          <div className="hidden sm:flex items-center gap-0.5 pl-2 ml-1 border-l border-slate-800">
            <button
              type="button"
              onClick={handleMinimize}
              aria-label="Minimize"
              className="w-7 h-7 flex items-center justify-center rounded-md hover:bg-slate-800 text-slate-500 hover:text-slate-200 transition-colors cursor-pointer"
            >
              <Minus className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={handleMaximize}
              aria-label="Maximize"
              className="w-7 h-7 flex items-center justify-center rounded-md hover:bg-slate-800 text-slate-500 hover:text-slate-200 transition-colors cursor-pointer"
            >
              {maximized ? <Copy className="w-3 h-3" /> : <Square className="w-3 h-3" />}
            </button>
            <button
              type="button"
              onClick={handleClose}
              aria-label="Close"
              className="w-7 h-7 flex items-center justify-center rounded-md hover:bg-rose-600 text-slate-500 hover:text-white transition-colors cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </header>
    );
  }
);
