import React, { useEffect, useMemo, useState } from "react";
import { api } from "../api";
import type { AppLanguage, HistoryPoint } from "../types";

interface HistoryChart24hProps {
  language: AppLanguage;
  accentHex: string;
  liveCpu?: number;
  liveRam?: number;
}

export const HistoryChart24h: React.FC<HistoryChart24hProps> = React.memo(({
  language,
  accentHex,
  liveCpu,
  liveRam,
}) => {
  const en = language === "en";
  const [hours, setHours] = useState<1 | 6 | 24>(24);
  const [points, setPoints] = useState<HistoryPoint[]>([]);

  useEffect(() => {
    let active = true;
    const load = () => {
      api
        .getTelemetryHistory(hours)
        .then((res) => {
          if (active) setPoints(res);
        })
        .catch(() => {});
    };
    load();
    const timer = setInterval(load, 60_000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [hours]);

  const width = 760;
  const height = 136;
  const padX = 4;
  const padY = 10;

  const fallbackCpu = points.length < 2 ? liveCpu : undefined;
  const fallbackRam = points.length < 2 ? liveRam : undefined;

  const { displayPoints, cpuPoly, ramPoly, avgCpu, peakCpu, peakRam } = useMemo(() => {
    const dp: HistoryPoint[] =
      points.length >= 2
        ? points
        : points.length === 1
        ? [
            points[0],
            {
              timestamp: Date.now(),
              cpuPercent: fallbackCpu ?? points[0].cpuPercent,
              ramPercent: fallbackRam ?? points[0].ramPercent,
              gpuPercent: points[0].gpuPercent,
              netBytesPerSec: points[0].netBytesPerSec,
              diskBytesPerSec: points[0].diskBytesPerSec,
            },
          ]
        : fallbackCpu != null && fallbackRam != null
        ? [
            {
              timestamp: Date.now() - 60_000,
              cpuPercent: fallbackCpu,
              ramPercent: fallbackRam,
              gpuPercent: 0,
              netBytesPerSec: 0,
              diskBytesPerSec: 0,
            },
            {
              timestamp: Date.now(),
              cpuPercent: fallbackCpu,
              ramPercent: fallbackRam,
              gpuPercent: 0,
              netBytesPerSec: 0,
              diskBytesPerSec: 0,
            },
          ]
        : [];

    const toPolyline = (getter: (p: HistoryPoint) => number) => {
      if (dp.length < 2) return "";
      const step = (width - padX * 2) / (dp.length - 1);
      return dp
        .map((p, i) => {
          const x = padX + i * step;
          const pct = Math.max(0, Math.min(100, getter(p)));
          const y = height - padY - (pct / 100) * (height - padY * 2);
          return `${x.toFixed(1)},${y.toFixed(1)}`;
        })
        .join(" ");
    };

    let sumCpu = 0;
    let maxCpu = 0;
    let maxRam = 0;
    for (const p of dp) {
      sumCpu += p.cpuPercent;
      if (p.cpuPercent > maxCpu) maxCpu = p.cpuPercent;
      if (p.ramPercent > maxRam) maxRam = p.ramPercent;
    }

    return {
      displayPoints: dp,
      cpuPoly: toPolyline((p) => p.cpuPercent),
      ramPoly: toPolyline((p) => p.ramPercent),
      avgCpu: dp.length > 0 ? sumCpu / dp.length : 0,
      peakCpu: maxCpu,
      peakRam: maxRam,
    };
  }, [points, fallbackCpu, fallbackRam]);

  const fmtTime = (ts: number) =>
    new Date(ts).toLocaleTimeString(en ? "en-US" : "id-ID", {
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    });

  return (
    <section className="surface-card p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-0.5">
          <h3 className="text-sm font-semibold text-slate-100">
            {en ? "Telemetry History" : "Riwayat Telemetri"}
          </h3>
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
            <span className="tabular-nums">
              {points.length} {en ? "samples" : "sampel"}
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">
              CPU {en ? "avg" : "rata"} {avgCpu.toFixed(0)}% / {en ? "peak" : "puncak"} {peakCpu.toFixed(0)}%
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">
              RAM {en ? "peak" : "puncak"} {peakRam.toFixed(0)}%
            </span>
          </div>
        </div>

        <div className="flex items-center gap-4">
          <div className="hidden sm:flex items-center gap-3.5 text-xs text-slate-400">
            <span className="flex items-center gap-1.5">
              <span className="w-2.5 h-0.5 rounded-full" style={{ backgroundColor: accentHex }} />
              CPU
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-2.5 h-0.5 rounded-full bg-emerald-400" />
              RAM
            </span>
          </div>

          <div className="inline-flex rounded-lg bg-slate-950 p-0.5 text-[11px] font-medium border border-slate-800">
            {([1, 6, 24] as const).map((h) => (
              <button
                key={h}
                type="button"
                onClick={() => setHours(h)}
                className={`px-2.5 py-1 rounded-md cursor-pointer transition-colors duration-150 ${
                  hours === h
                    ? "bg-slate-800 text-slate-100"
                    : "text-slate-500 hover:text-slate-200"
                }`}
              >
                {h}H
              </button>
            ))}
          </div>
        </div>
      </div>

      <div>
        <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-36 overflow-visible">
          {[25, 50, 75].map((lvl) => {
            const y = height - padY - (lvl / 100) * (height - padY * 2);
            return (
              <line
                key={lvl}
                x1={padX}
                x2={width - padX}
                y1={y}
                y2={y}
                stroke="currentColor"
                className="text-slate-800"
                strokeDasharray="2 5"
                strokeWidth="1"
              />
            );
          })}
          {ramPoly && (
            <polyline
              fill="none"
              stroke="#10b981"
              strokeWidth="1.75"
              strokeLinejoin="round"
              strokeLinecap="round"
              points={ramPoly}
              opacity="0.85"
            />
          )}
          {cpuPoly && (
            <polyline
              fill="none"
              stroke={accentHex}
              strokeWidth="2"
              strokeLinejoin="round"
              strokeLinecap="round"
              points={cpuPoly}
            />
          )}
        </svg>

        <div className="flex items-center justify-between text-[11px] font-mono tabular-nums text-slate-500 mt-2">
          <span>{displayPoints.length > 0 ? fmtTime(displayPoints[0].timestamp) : "--:--"}</span>
          <span>
            {displayPoints.length > 0
              ? fmtTime(displayPoints[displayPoints.length - 1].timestamp)
              : "--:--"}
          </span>
        </div>
      </div>
    </section>
  );
});
