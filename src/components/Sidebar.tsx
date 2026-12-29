import React from "react";
import {
  Activity,
  Cpu,
  FileCheck2,
  HardDrive,
  HeartPulse,
  HelpCircle,
  Minimize2,
  PictureInPicture2,
  Radar,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Wrench,
} from "lucide-react";
import type { AppLanguage, NavTab } from "../types";
import { t } from "../utils/i18n";

interface SidebarProps {
  activeTab: NavTab;
  onSelect: (tab: NavTab) => void;
  language: AppLanguage;
  hostname?: string;
  username?: string;
  isAdmin?: boolean;
  watchdogCount: number;
  onRestartAdmin: () => void;
  onHideToTray: () => void;
  onToggleWidget: () => void;
  onOpenSettings: () => void;
}

type NavEntry = {
  id: NavTab;
  label: string;
  icon: React.ComponentType<{ className?: string; style?: React.CSSProperties }>;
  badge?: number;
};

export const Sidebar: React.FC<SidebarProps> = React.memo(({
  activeTab,
  onSelect,
  language,
  hostname,
  username,
  isAdmin,
  watchdogCount,
  onRestartAdmin,
  onHideToTray,
  onToggleWidget,
  onOpenSettings,
}) => {
  const en = language === "en";

  const groups: { title: string; items: NavEntry[] }[] = [
    {
      title: en ? "Monitoring" : "Pemantauan",
      items: [
        { id: "dashboard", label: t(language, "navOverview"), icon: Activity },
        { id: "processes", label: t(language, "navProcesses"), icon: Cpu },
        { id: "health", label: t(language, "navHardwareHealth"), icon: HeartPulse },
        { id: "storage", label: t(language, "navStorage"), icon: HardDrive },
      ],
    },
    {
      title: en ? "Security" : "Keamanan",
      items: [
        {
          id: "security",
          label: t(language, "navSecurity"),
          icon: ShieldCheck,
          badge: watchdogCount > 0 ? watchdogCount : undefined,
        },
        { id: "scan", label: t(language, "navScan"), icon: Radar },
        { id: "workbench", label: t(language, "navWorkbench"), icon: FileCheck2 },
      ],
    },
    {
      title: en ? "System" : "Sistem",
      items: [
        { id: "tools", label: t(language, "navTools"), icon: Wrench },
        { id: "help", label: t(language, "navHelp"), icon: HelpCircle },
      ],
    },
  ];

  return (
    <aside className="w-60 shrink-0 bg-slate-900 border-r border-slate-800 flex flex-col justify-between select-none">
      <nav className="p-3.5 space-y-5 overflow-y-auto">
        {groups.map((group) => (
          <div key={group.title} className="space-y-1">
            <div className="px-3 pb-1 text-[11px] font-medium text-slate-500">
              {group.title}
            </div>
            {group.items.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelect(item.id)}
                  className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-lg text-left text-[13px] transition-colors duration-150 cursor-pointer whitespace-nowrap ${
                    active
                      ? "font-semibold text-slate-50"
                      : "font-medium text-slate-400 hover:text-slate-100 hover:bg-slate-800/50"
                  }`}
                  style={active ? { backgroundColor: "var(--accent-soft)" } : undefined}
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <Icon
                      className="w-4 h-4 shrink-0"
                      style={active ? { color: "var(--accent-hex)" } : undefined}
                    />
                    <span className="truncate">{item.label}</span>
                  </span>
                  {item.badge && (
                    <span className="font-mono text-[11px] font-semibold text-amber-400 tabular-nums shrink-0">
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        ))}
      </nav>

      {/* Quiet bottom section without nested cards */}
      <div className="px-3.5 py-3.5 border-t border-slate-800 space-y-3">
        <div className="px-2">
          <div className="flex items-center gap-1.5 text-xs font-medium text-slate-200 truncate">
            <span className="truncate">
              {hostname || (en ? "Loading..." : "Memuat...")}
            </span>
          </div>
          <div className="flex items-center gap-1.5 text-[11px] text-slate-500 mt-0.5 truncate">
            <span className="truncate">{username || "-"}</span>
            <span aria-hidden="true">·</span>
            <span className={isAdmin ? "text-emerald-400 font-medium" : ""}>
              {isAdmin ? "Admin" : "User"}
            </span>
          </div>
        </div>

        <div className="space-y-0.5">
          <button
            type="button"
            onClick={onOpenSettings}
            className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-[13px] transition-colors duration-150 cursor-pointer whitespace-nowrap ${
              activeTab === "settings"
                ? "font-semibold text-slate-50"
                : "font-medium text-slate-400 hover:text-slate-100 hover:bg-slate-800/50"
            }`}
            style={activeTab === "settings" ? { backgroundColor: "var(--accent-soft)" } : undefined}
          >
            <Settings
              className="w-4 h-4 shrink-0"
              style={activeTab === "settings" ? { color: "var(--accent-hex)" } : undefined}
            />
            {t(language, "settingsTitle")}
          </button>

          <div className="grid grid-cols-2 gap-1 pt-1">
            <button
              type="button"
              onClick={onToggleWidget}
              title="Toggle Mini HUD Widget"
              className="flex items-center justify-center gap-1.5 px-2 py-1.5 rounded-lg text-[11px] font-medium text-slate-400 hover:text-slate-100 hover:bg-slate-800/50 transition-colors cursor-pointer whitespace-nowrap"
            >
              <PictureInPicture2 className="w-3.5 h-3.5 shrink-0" />
              {t(language, "widget")}
            </button>
            <button
              type="button"
              onClick={onHideToTray}
              title="Ctrl+Shift+M"
              className="flex items-center justify-center gap-1.5 px-2 py-1.5 rounded-lg text-[11px] font-medium text-slate-400 hover:text-slate-100 hover:bg-slate-800/50 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Minimize2 className="w-3.5 h-3.5 shrink-0" />
              {t(language, "toTray")}
            </button>
          </div>

          {!isAdmin && (
            <button
              type="button"
              onClick={onRestartAdmin}
              className="w-full flex items-center justify-center gap-1.5 px-3 py-2 mt-1 rounded-lg text-[11px] font-medium bg-amber-500/10 hover:bg-amber-500/15 text-amber-400 transition-colors cursor-pointer whitespace-nowrap"
            >
              <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
              {t(language, "runAdmin")}
            </button>
          )}
        </div>
      </div>
    </aside>
  );
});
