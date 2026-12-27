import React, { useCallback, useEffect, useState } from "react";
import {
  Bell,
  BellRing,
  Check,
  Clock,
  History,
  Loader2,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Trash2,
  Volume2,
  X,
} from "lucide-react";
import { api } from "../../api";
import type {
  AlertActions,
  AlertHistoryEntry,
  AlertRule,
  AlertRuleKind,
  AlertRulesConfig,
} from "../../types";
import { BTN_PRIMARY, BTN_SECONDARY, CARD_CLS, INPUT_CLS, errText } from "./shared";

interface AlertsPanelProps {
  en: boolean;
  onToast: (type: "success" | "error" | "info", text: string) => void;
}

interface KindMeta {
  id: string;
  en: string;
  numeric: boolean;
  unit: string;
  defaultThreshold: number | null;
}

const KIND_META: Record<AlertRuleKind, KindMeta> = {
  cpu: { id: "Beban CPU (%) mencapai ambang", en: "CPU load (%) reaches threshold", numeric: true, unit: "%", defaultThreshold: 95 },
  ram: { id: "Penggunaan RAM (%) mencapai ambang", en: "RAM usage (%) reaches threshold", numeric: true, unit: "%", defaultThreshold: 90 },
  temp: { id: "Suhu (°C) mencapai ambang", en: "Temperature (°C) reaches threshold", numeric: true, unit: "°C", defaultThreshold: 85 },
  diskFreeGb: { id: "Ruang bebas C: (GB) di bawah ambang", en: "Free space on C: (GB) below threshold", numeric: true, unit: "GB", defaultThreshold: 10 },
  battery: { id: "Baterai (%) di bawah ambang saat tidak mengisi", en: "Battery (%) below threshold while not charging", numeric: true, unit: "%", defaultThreshold: 20 },
  processFromTemp: { id: "Proses baru berjalan dari folder Temp/Downloads", en: "New process running from Temp/Downloads folder", numeric: false, unit: "", defaultThreshold: null },
  newListeningPort: { id: "Port listening baru terbuka", en: "New listening port opens", numeric: false, unit: "", defaultThreshold: null },
  hostsChanged: { id: "File hosts berubah", en: "Hosts file changes", numeric: false, unit: "", defaultThreshold: null },
  startupChanged: { id: "Item startup berubah", en: "Startup items change", numeric: false, unit: "", defaultThreshold: null },
  baselineDrift: { id: "Ada drift dari baseline terakhir", en: "Drift from the latest baseline", numeric: false, unit: "", defaultThreshold: null },
};

const KIND_ORDER: AlertRuleKind[] = [
  "cpu",
  "ram",
  "temp",
  "diskFreeGb",
  "battery",
  "processFromTemp",
  "newListeningPort",
  "hostsChanged",
  "startupChanged",
  "baselineDrift",
];

function kindLabel(kind: AlertRuleKind, en: boolean): string {
  const m = KIND_META[kind];
  return m ? (en ? m.en : m.id) : kind;
}

function newRule(idx: number): AlertRule {
  return {
    id: `custom-rule-${Date.now().toString(36)}-${idx}`,
    name: "",
    enabled: true,
    kind: "cpu",
    threshold: 95,
    durationSecs: 15,
    cooldownSecs: 300,
    actions: { toast: true, audit: true, notify: false, sound: false },
  };
}

export const AlertsPanel: React.FC<AlertsPanelProps> = ({ en, onToast }) => {
  const [config, setConfig] = useState<AlertRulesConfig | null>(null);
  const [presets, setPresets] = useState<AlertRule[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [history, setHistory] = useState<AlertHistoryEntry[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyClearing, setHistoryClearing] = useState(false);

  const loadHistory = useCallback(async () => {
    setHistoryLoading(true);
    try {
      setHistory(await api.getAlertHistory(200));
    } catch (e) {
      onToast(
        "error",
        `${en ? "Failed to load alert history" : "Gagal memuat riwayat alert"}: ${errText(e)}`
      );
    } finally {
      setHistoryLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [en, onToast]);

  const handleClearHistory = async () => {
    if (historyClearing) return;
    const ok = window.confirm(
      en
        ? "Clear all stored alert history? This cannot be undone."
        : "Hapus seluruh riwayat alert yang tersimpan? Tindakan ini tidak dapat dibatalkan."
    );
    if (!ok) return;
    setHistoryClearing(true);
    try {
      await api.clearAlertHistory();
      setHistory([]);
      onToast("success", en ? "Alert history cleared." : "Riwayat alert dihapus.");
    } catch (e) {
      onToast(
        "error",
        `${en ? "Failed to clear alert history" : "Gagal menghapus riwayat alert"}: ${errText(e)}`
      );
    } finally {
      setHistoryClearing(false);
    }
  };

  useEffect(() => {
    void loadHistory();
  }, [loadHistory]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [cfg, pre] = await Promise.all([api.getAlertRules(), api.getAlertPresets()]);
      setConfig(cfg);
      setPresets(pre);
      setDirty(false);
    } catch (e) {
      onToast(
        "error",
        `${en ? "Failed to load alert rules" : "Gagal memuat aturan alert"}: ${errText(e)}`
      );
    } finally {
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [en, onToast]);

  useEffect(() => {
    void load();
  }, [load]);

  const mutate = (fn: (cfg: AlertRulesConfig) => AlertRulesConfig) => {
    setConfig((prev) => (prev ? fn(prev) : prev));
    setDirty(true);
  };

  const updateRule = (index: number, patch: Partial<AlertRule>) => {
    mutate((cfg) => ({
      ...cfg,
      rules: cfg.rules.map((r, i) => (i === index ? { ...r, ...patch } : r)),
    }));
  };

  const updateActions = (index: number, patch: Partial<AlertActions>) => {
    mutate((cfg) => ({
      ...cfg,
      rules: cfg.rules.map((r, i) =>
        i === index ? { ...r, actions: { ...r.actions, ...patch } } : r
      ),
    }));
  };

  const handleKindChange = (index: number, kind: AlertRuleKind) => {
    const meta = KIND_META[kind];
    updateRule(index, {
      kind,
      threshold: meta.numeric ? meta.defaultThreshold : null,
    });
  };

  const addRule = () => {
    mutate((cfg) => {
      if (cfg.rules.length >= 50) return cfg;
      return { ...cfg, rules: [...cfg.rules, newRule(cfg.rules.length)] };
    });
  };

  const removeRule = (index: number) => {
    mutate((cfg) => ({ ...cfg, rules: cfg.rules.filter((_, i) => i !== index) }));
  };

  const loadPresets = () => {
    const ok = window.confirm(
      en
        ? "Replace the current rule list with the built-in presets? Unsaved edits will be lost."
        : "Ganti daftar aturan saat ini dengan preset bawaan? Perubahan yang belum disimpan akan hilang."
    );
    if (!ok) return;
    mutate((cfg) => ({ ...cfg, rules: presets.map((r) => ({ ...r, actions: { ...r.actions } })) }));
  };

  const handleSave = async () => {
    if (!config || saving) return;
    setSaving(true);
    try {
      const saved = await api.saveAlertRules(config);
      setConfig(saved);
      setDirty(false);
      onToast(
        "success",
        saved.enabled
          ? en
            ? `Alert rules saved (${saved.rules.length} rules, evaluation active).`
            : `Aturan alert disimpan (${saved.rules.length} aturan, evaluasi aktif).`
          : en
          ? `Alert rules saved (${saved.rules.length} rules, evaluation off).`
          : `Aturan alert disimpan (${saved.rules.length} aturan, evaluasi nonaktif).`
      );
    } catch (e) {
      onToast(
        "error",
        `${en ? "Failed to save alert rules" : "Gagal menyimpan aturan alert"}: ${errText(e)}`
      );
    } finally {
      setSaving(false);
    }
  };

  if (loading && !config) {
    return (
      <div className="rounded-md bg-slate-900 border border-slate-800 p-5 flex items-center justify-center gap-2 text-xs text-slate-400">
        <Loader2 className="w-4 h-4 animate-spin" />
        {en ? "Loading alert rules..." : "Memuat aturan alert..."}
      </div>
    );
  }
  if (!config) return null;

  const enabledCount = config.rules.filter((r) => r.enabled).length;

  return (
    <div className="space-y-4">
      {/* Master switch & simpan */}
      <div className={CARD_CLS}>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1 max-w-2xl">
            <div className="flex items-center gap-2">
              <BellRing className="w-4 h-4 text-cyan-400" />
              <h3 className="text-sm font-semibold text-slate-100">
                {en ? "Custom Alert Rules" : "Aturan Alert Kustom"}
              </h3>
              {dirty && (
                <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-amber-500/15 border border-amber-500/30 text-amber-300">
                  {en ? "Unsaved" : "Belum disimpan"}
                </span>
              )}
            </div>
            <p className="text-xs text-slate-400">
              {en
                ? "Local rules evaluated by the background monitor every 3 seconds (CPU, RAM, temperature, disk, battery) and a lightweight worker every 15 seconds (new processes from Temp/Downloads, new listening ports, hosts/startup changes, baseline drift). Built-in cooldown prevents spam; optional actions include toast, Audit Trail, Windows notification, and a short sound."
                : "Aturan lokal dievaluasi pemantau latar belakang tiap 3 detik (CPU, RAM, suhu, disk, baterai) dan worker ringan tiap 15 detik (proses baru dari Temp/Downloads, port listening baru, perubahan hosts/startup, drift baseline). Cooldown mencegah spam; aksi opsional mencakup toast, Audit Trail, notifikasi Windows, dan bunyi singkat."}
            </p>
          </div>
          <div className="flex items-center gap-2">
            {dirty && (
              <button
                type="button"
                onClick={() => void load()}
                className={BTN_SECONDARY}
                title={en ? "Discard unsaved edits" : "Batalkan perubahan belum disimpan"}
              >
                <X className="w-3.5 h-3.5" />
                {en ? "Discard" : "Batal"}
              </button>
            )}
            <button
              type="button"
              onClick={() => void handleSave()}
              disabled={saving}
              className={BTN_PRIMARY}
            >
              {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
              {en ? "Save Rules" : "Simpan Aturan"}
            </button>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-md bg-slate-950/60 border border-slate-800 px-3.5 py-3">
          <label className="flex items-center gap-3 cursor-pointer select-none">
            <button
              type="button"
              role="switch"
              aria-checked={config.enabled}
              onClick={() => mutate((cfg) => ({ ...cfg, enabled: !cfg.enabled }))}
              className={`relative w-10 h-5 rounded-full transition-colors cursor-pointer ${
                config.enabled ? "bg-cyan-600" : "bg-slate-700"
              }`}
            >
              <span
                className={`absolute top-0.5 left-0.5 w-4 h-4 rounded-full bg-white transition-transform ${
                  config.enabled ? "translate-x-5" : "translate-x-0"
                }`}
              />
            </button>
            <div>
              <div className="text-xs font-semibold text-slate-100">
                {config.enabled
                  ? en
                    ? "Alert evaluation is active"
                    : "Evaluasi alert aktif"
                  : en
                  ? "Alert evaluation is off"
                  : "Evaluasi alert nonaktif"}
              </div>
              <div className="text-[11px] text-slate-400">
                {en
                  ? `${enabledCount} of ${config.rules.length} rules enabled. Nothing is monitored while off.`
                  : `${enabledCount} dari ${config.rules.length} aturan aktif. Tidak ada pemantauan saat nonaktif.`}
              </div>
            </div>
          </label>
          <div className="flex items-center gap-2">
            <button type="button" onClick={loadPresets} className={BTN_SECONDARY}>
              <RotateCcw className="w-3.5 h-3.5" />
              {en ? "Load Presets" : "Muat Preset"}
            </button>
            <button
              type="button"
              onClick={addRule}
              disabled={config.rules.length >= 50}
              className={BTN_SECONDARY}
            >
              <Plus className="w-3.5 h-3.5" />
              {en ? "Add Rule" : "Tambah Aturan"}
            </button>
          </div>
        </div>
        <div className="mt-2 text-[10px] text-slate-500">
          {en
            ? "Evaluation happens in the Rust backend even when SandiDesk is minimized to tray. Config is stored in %LOCALAPPDATA%\\SandiDesk\\alerts\\rules.json. Max 50 rules."
            : "Evaluasi berjalan di backend Rust meski SandiDesk diminimalkan ke tray. Konfigurasi disimpan di %LOCALAPPDATA%\\SandiDesk\\alerts\\rules.json. Maks 50 aturan."}
        </div>
      </div>

      {config.rules.length === 0 ? (
        <div className="rounded-md bg-slate-900 border border-slate-800 p-5 text-center text-xs text-slate-400">
          {en
            ? "No rules yet. Add a rule or load the built-in presets."
            : "Belum ada aturan. Tambahkan aturan atau muat preset bawaan."}
        </div>
      ) : (
        <div className="space-y-2.5">
          {config.rules.map((rule, index) => {
            const meta = KIND_META[rule.kind];
            return (
              <div
                key={`${rule.id}-${index}`}
                className={`${CARD_CLS} ${rule.enabled ? "" : "opacity-70"}`}
              >
                <div className="flex flex-wrap items-start gap-3">
                  <input
                    type="checkbox"
                    checked={rule.enabled}
                    onChange={(e) => updateRule(index, { enabled: e.target.checked })}
                    className="mt-1 accent-cyan-500 cursor-pointer"
                    title={en ? "Enable this rule" : "Aktifkan aturan ini"}
                  />
                  <div className="flex-1 min-w-[240px] space-y-2.5">
                    <div className="flex flex-wrap gap-2">
                      <input
                        type="text"
                        value={rule.name}
                        onChange={(e) => updateRule(index, { name: e.target.value })}
                        maxLength={80}
                        placeholder={en ? "Rule name" : "Nama aturan"}
                        className={`${INPUT_CLS} flex-1 min-w-[180px] font-semibold`}
                      />
                      <select
                        value={rule.kind}
                        onChange={(e) => handleKindChange(index, e.target.value as AlertRuleKind)}
                        className={`${INPUT_CLS} w-auto min-w-[230px] cursor-pointer`}
                      >
                        {KIND_ORDER.map((k) => (
                          <option key={k} value={k}>
                            {kindLabel(k, en)}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="flex flex-wrap items-end gap-3">
                      {meta?.numeric && (
                        <label className="text-[10px] text-slate-400 space-y-1">
                          <span className="block uppercase tracking-wide">
                            {en ? "Threshold" : "Ambang"} {meta.unit ? `(${meta.unit})` : ""}
                          </span>
                          <input
                            type="number"
                            step="any"
                            value={rule.threshold ?? ""}
                            onChange={(e) =>
                              updateRule(index, {
                                threshold: e.target.value === "" ? null : Number(e.target.value),
                              })
                            }
                            className={`${INPUT_CLS} w-28 font-mono`}
                          />
                        </label>
                      )}
                      <label className="text-[10px] text-slate-400 space-y-1">
                        <span className="block uppercase tracking-wide">
                          {en ? "Hold duration (sec)" : "Durasi bertahan (dtk)"}
                        </span>
                        <input
                          type="number"
                          min={0}
                          max={3600}
                          value={rule.durationSecs}
                          onChange={(e) =>
                            updateRule(index, {
                              durationSecs: Math.max(0, Math.floor(Number(e.target.value) || 0)),
                            })
                          }
                          className={`${INPUT_CLS} w-28 font-mono`}
                        />
                      </label>
                      <label className="text-[10px] text-slate-400 space-y-1">
                        <span className="block uppercase tracking-wide">
                          {en ? "Cooldown (sec)" : "Cooldown (dtk)"}
                        </span>
                        <input
                          type="number"
                          min={5}
                          max={86400}
                          value={rule.cooldownSecs}
                          onChange={(e) =>
                            updateRule(index, {
                              cooldownSecs: Math.max(0, Math.floor(Number(e.target.value) || 0)),
                            })
                          }
                          className={`${INPUT_CLS} w-28 font-mono`}
                        />
                      </label>
                      {!meta?.numeric && (
                        <div className="text-[10px] text-slate-500 pb-2">
                          {en
                            ? "Stateful rule: deep-checked every 15 seconds"
                            : "Aturan stateful: diperiksa tiap 15 detik"}
                        </div>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-300">
                      <span className="text-slate-500 text-[10px] uppercase tracking-wide">
                        {en ? "Actions:" : "Aksi:"}
                      </span>
                      <label className="inline-flex items-center gap-1.5 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={rule.actions.toast}
                          onChange={(e) => updateActions(index, { toast: e.target.checked })}
                          className="accent-cyan-500"
                        />
                        <Bell className="w-3 h-3" /> {en ? "Toast" : "Toast"}
                      </label>
                      <label className="inline-flex items-center gap-1.5 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={rule.actions.audit}
                          onChange={(e) => updateActions(index, { audit: e.target.checked })}
                          className="accent-cyan-500"
                        />
                        <History className="w-3 h-3" /> Audit Trail
                      </label>
                      <label className="inline-flex items-center gap-1.5 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={rule.actions.notify}
                          onChange={(e) => updateActions(index, { notify: e.target.checked })}
                          className="accent-cyan-500"
                        />
                        <BellRing className="w-3 h-3" /> {en ? "Windows notification" : "Notifikasi Windows"}
                      </label>
                      <label className="inline-flex items-center gap-1.5 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={rule.actions.sound}
                          onChange={(e) => updateActions(index, { sound: e.target.checked })}
                          className="accent-cyan-500"
                        />
                        <Volume2 className="w-3 h-3" /> {en ? "Sound" : "Suara"}
                      </label>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => removeRule(index)}
                    className="p-1.5 rounded-md bg-slate-800 hover:bg-rose-600/80 text-slate-300 hover:text-white cursor-pointer transition"
                    title={en ? "Delete rule" : "Hapus aturan"}
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
                <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[10px] text-slate-500 font-mono">
                  <span>id: {rule.id}</span>
                  <span className="inline-flex items-center gap-1">
                    <Check className="w-3 h-3 text-emerald-400" />
                    {en ? "min cooldown 5s, auto-sanitized on save" : "cooldown min 5 dtk, disanitasi otomatis saat simpan"}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Riwayat alert terpicu */}
      <div className={CARD_CLS}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1 max-w-2xl">
            <div className="flex items-center gap-2">
              <History className="w-4 h-4 text-cyan-400" />
              <h3 className="text-sm font-semibold text-slate-100">
                {en ? "Triggered Alert History" : "Riwayat Alert Terpicu"}
              </h3>
              {history.length > 0 && (
                <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-cyan-500/15 border border-cyan-500/30 text-cyan-300">
                  {history.length}
                </span>
              )}
            </div>
            <p className="text-xs text-slate-400">
              {en
                ? "Every triggered alert is recorded here (newest first) even if toast/notification is off. Up to 500 most recent entries are kept in %LOCALAPPDATA%\\SandiDesk\\alerts\\events.jsonl."
                : "Setiap alert yang terpicu dicatat di sini (terbaru lebih dulu) meski toast/notifikasi nonaktif. Maksimal 500 entri terbaru disimpan di %LOCALAPPDATA%\\SandiDesk\\alerts\\events.jsonl."}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void loadHistory()}
              disabled={historyLoading}
              className={BTN_SECONDARY}
            >
              <RefreshCw className={`w-3.5 h-3.5 ${historyLoading ? "animate-spin" : ""}`} />
              {en ? "Refresh" : "Segarkan"}
            </button>
            <button
              type="button"
              onClick={() => void handleClearHistory()}
              disabled={historyClearing || history.length === 0}
              className={BTN_SECONDARY}
            >
              {historyClearing ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Trash2 className="w-3.5 h-3.5" />
              )}
              {en ? "Clear" : "Hapus"}
            </button>
          </div>
        </div>

        {history.length === 0 ? (
          <div className="mt-3 rounded-md bg-slate-950/50 border border-slate-800 px-3 py-4 text-center text-[11px] text-slate-500">
            {historyLoading
              ? en
                ? "Loading history..."
                : "Memuat riwayat..."
              : en
              ? "No alerts have triggered yet."
              : "Belum ada alert yang terpicu."}
          </div>
        ) : (
          <div className="mt-3 rounded-md bg-slate-950/50 border border-slate-800 divide-y divide-slate-800/70 max-h-80 overflow-y-auto">
            {history.map((h, i) => {
              const tone =
                h.severity === "critical"
                  ? "text-rose-300 border-rose-500/40 bg-rose-500/10"
                  : h.severity === "warning"
                  ? "text-amber-300 border-amber-500/40 bg-amber-500/10"
                  : "text-cyan-300 border-cyan-500/40 bg-cyan-500/10";
              return (
                <div key={`${h.ts}-${h.ruleId}-${i}`} className="px-3 py-2 text-[11px] space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <Clock className="w-3 h-3 text-slate-500 shrink-0" />
                    <span className="font-mono text-slate-400">
                      {h.ts.replace("T", " ").replace(/\.\d+Z$/, "Z").replace(/Z$/, " UTC")}
                    </span>
                    <span className="font-semibold text-slate-200">{h.ruleName}</span>
                    <span
                      className={`text-[9px] font-bold uppercase px-1.5 py-0.5 rounded border ${tone}`}
                    >
                      {h.severity || "info"}
                    </span>
                    <span className="text-[10px] text-slate-500 font-mono ml-auto">{h.kind}</span>
                  </div>
                  <div className="text-slate-300 pl-5 break-words">{h.message}</div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
