import React, { useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  FolderOpen,
  HardDrive,
  Loader2,
  Search,
  Usb,
} from "lucide-react";
import { api } from "../../api";
import type { UsbHistoryReport } from "../../types";
import { BTN_PRIMARY, CARD_CLS, errText } from "./shared";

interface UsbPanelProps {
  en: boolean;
  onToast: (type: "success" | "error" | "info", text: string) => void;
}

function formatTime(ts: string): string {
  if (!ts) return "—";
  return ts.replace("T", " ").replace(/Z$/, " UTC");
}

export const UsbPanel: React.FC<UsbPanelProps> = ({ en, onToast }) => {
  const [scanning, setScanning] = useState(false);
  const [report, setReport] = useState<UsbHistoryReport | null>(null);
  const [filter, setFilter] = useState("");
  const [classFilter, setClassFilter] = useState<"all" | "Storage" | "USB">("all");

  const handleScan = async () => {
    if (scanning) return;
    setScanning(true);
    try {
      const res = await api.scanUsbHistory();
      setReport(res);
      onToast(
        res.devices.length > 0 ? "success" : "info",
        en
          ? `USB history read: ${res.devices.length} device entries found.`
          : `Riwayat USB terbaca: ${res.devices.length} entri perangkat ditemukan.`
      );
    } catch (e) {
      onToast(
        "error",
        `${en ? "Failed to scan USB history" : "Gagal memindai riwayat USB"}: ${errText(e)}`
      );
    } finally {
      setScanning(false);
    }
  };

  const q = filter.trim().toLowerCase();
  const devices = (report?.devices ?? []).filter((d) => {
    if (classFilter !== "all" && d.class !== classFilter) return false;
    if (!q) return true;
    return (
      d.name.toLowerCase().includes(q) ||
      d.vendor.toLowerCase().includes(q) ||
      d.product.toLowerCase().includes(q) ||
      d.serial.toLowerCase().includes(q) ||
      d.id.toLowerCase().includes(q)
    );
  });

  const storageCount = report?.devices.filter((d) => d.class === "Storage").length ?? 0;
  const otherCount = (report?.devices.length ?? 0) - storageCount;

  return (
    <div className="space-y-4">
      <div className={CARD_CLS}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1 max-w-2xl">
            <div className="flex items-center gap-2">
              <Usb className="w-4 h-4 text-cyan-400" />
              <h3 className="text-sm font-semibold text-slate-100">
                {en ? "USB Device History (Manual)" : "Riwayat Perangkat USB (Manual)"}
              </h3>
            </div>
            <p className="text-xs text-slate-400">
              {en
                ? "Reads the Windows registry (read-only) for USB devices that have ever been connected to this PC: storage devices from USBSTOR and other USB devices from the USB enum key. Nothing runs in the background — the scan only happens when you press the button below. The registry does not keep a reliable last-connected timestamp, so none is shown."
                : "Membaca registry Windows (hanya baca) untuk perangkat USB yang pernah terhubung ke PC ini: perangkat penyimpanan dari USBSTOR dan perangkat USB lain dari key enum USB. Tidak ada pemantauan latar belakang — pemindaian hanya berjalan saat Anda menekan tombol di bawah. Registry tidak menyimpan waktu terakhir terhubung yang dapat dipastikan, jadi waktu tidak ditampilkan."}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void handleScan()}
              disabled={scanning}
              className={BTN_PRIMARY}
            >
              {scanning ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Search className="w-3.5 h-3.5" />
              )}
              {scanning
                ? en
                  ? "Scanning..."
                  : "Memindai..."
                : en
                ? "Scan USB History"
                : "Pindai Riwayat USB"}
            </button>
          </div>
        </div>
        <div className="mt-2 text-[10px] text-slate-500">
          {en
            ? "Each scan writes a JSON copy to %LOCALAPPDATA%\\SandiDesk\\reports\\SandiDesk-USB-History-*.json and is recorded in the Audit Trail. The contents of connected drives are not read or modified."
            : "Setiap pemindaian menulis salinan JSON ke %LOCALAPPDATA%\\SandiDesk\\reports\\SandiDesk-USB-History-*.json dan dicatat di Audit Trail. Isi drive tidak dibaca atau diubah."}
        </div>
      </div>

      {!report ? (
        <div className="rounded-md bg-slate-900 border border-slate-800 p-6 text-center space-y-2">
          <HardDrive className="w-6 h-6 text-slate-600 mx-auto" />
          <div className="text-xs text-slate-300 font-medium">
            {en ? "No USB history loaded yet" : "Riwayat USB belum dimuat"}
          </div>
          <div className="text-[11px] text-slate-500">
            {en
              ? "Click Scan USB History above to read the registry and generate a local JSON report."
              : "Klik Pindai Riwayat USB di atas untuk membaca registry dan membuat laporan JSON lokal."}
          </div>
        </div>
      ) : (
        <>
          {report.warnings.length > 0 && (
            <div className="rounded-md bg-amber-500/10 border border-amber-500/30 px-3 py-2 text-[11px] text-amber-200 space-y-1">
              {report.warnings.map((w, i) => (
                <div key={i} className="flex items-start gap-1.5">
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                  <span>{w}</span>
                </div>
              ))}
            </div>
          )}

          <div className={CARD_CLS}>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                  <span className="text-sm font-semibold text-slate-100">
                    {en ? "Scan result" : "Hasil pemindaian"}
                  </span>
                  <span className="text-[10px] text-slate-500">
                    {formatTime(report.scannedAt)}
                  </span>
                </div>
                <div className="text-[11px] text-slate-400">
                  {report.devices.length} {en ? "device entries" : "entri perangkat"} &middot;{" "}
                  {storageCount} {en ? "storage" : "penyimpanan"} &middot; {otherCount}{" "}
                  {en ? "other USB" : "USB lain"}
                </div>
                <div className="text-[10px] text-slate-500 flex items-center gap-1.5">
                  <span className="font-mono break-all">{report.exportedPath}</span>
                  <button
                    type="button"
                    onClick={() => void api.openInExplorer(report.exportedPath)}
                    className="shrink-0 inline-flex items-center gap-1 text-cyan-300 hover:text-cyan-200 underline cursor-pointer"
                  >
                    <FolderOpen className="w-3 h-3" />
                    {en ? "Show" : "Buka"}
                  </button>
                </div>
              </div>
            </div>

            {report.devices.length > 0 && (
              <>
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <input
                    type="text"
                    value={filter}
                    onChange={(e) => setFilter(e.target.value)}
                    placeholder={
                      en
                        ? "Filter by name, vendor, product, serial..."
                        : "Filter nama, vendor, produk, serial..."
                    }
                    className="flex-1 min-w-[200px] rounded-md bg-slate-950/70 border border-slate-800 px-3 py-1.5 text-xs text-slate-100 placeholder:text-slate-600 focus:outline-none focus:border-cyan-600/70"
                  />
                  <select
                    value={classFilter}
                    onChange={(e) => setClassFilter(e.target.value as "all" | "Storage" | "USB")}
                    className="rounded-md bg-slate-950/70 border border-slate-800 px-2.5 py-1.5 text-xs text-slate-100 cursor-pointer focus:outline-none focus:border-cyan-600/70"
                  >
                    <option value="all">{en ? "All classes" : "Semua kelas"}</option>
                    <option value="Storage">{en ? "Storage only" : "Penyimpanan saja"}</option>
                    <option value="USB">{en ? "Other USB only" : "USB lain saja"}</option>
                  </select>
                </div>

                <div className="mt-3 overflow-x-auto rounded-md border border-slate-800">
                  <table className="w-full text-left text-[11px]">
                    <thead className="bg-slate-950/70 text-slate-400">
                      <tr>
                        <th className="px-2.5 py-2 font-medium">{en ? "Class" : "Kelas"}</th>
                        <th className="px-2.5 py-2 font-medium">{en ? "Name" : "Nama"}</th>
                        <th className="px-2.5 py-2 font-medium">Vendor</th>
                        <th className="px-2.5 py-2 font-medium">Product</th>
                        <th className="px-2.5 py-2 font-medium">Serial</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/70">
                      {devices.map((d) => (
                        <tr key={d.id} className="hover:bg-slate-800/40">
                          <td className="px-2.5 py-2">
                            <span
                              className={`text-[10px] font-bold uppercase px-1.5 py-0.5 rounded border ${
                                d.class === "Storage"
                                  ? "bg-cyan-500/10 border-cyan-500/30 text-cyan-300"
                                  : "bg-slate-700/40 border-slate-600/40 text-slate-300"
                              }`}
                            >
                              {d.class}
                            </span>
                          </td>
                          <td className="px-2.5 py-2 text-slate-100">{d.name}</td>
                          <td className="px-2.5 py-2 text-slate-300">{d.vendor || "—"}</td>
                          <td className="px-2.5 py-2 text-slate-300">{d.product || "—"}</td>
                          <td
                            className="px-2.5 py-2 font-mono text-slate-400 break-all"
                            title={d.id}
                          >
                            {d.serial || "—"}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  {devices.length === 0 && (
                    <div className="px-3 py-4 text-center text-[11px] text-slate-500">
                      {en ? "No devices match the filter." : "Tidak ada perangkat yang cocok dengan filter."}
                    </div>
                  )}
                </div>
              </>
            )}
          </div>
        </>
      )}
    </div>
  );
};
