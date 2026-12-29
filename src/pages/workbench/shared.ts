export function errText(e: unknown): string {
  if (typeof e === "string") return e;
  if (e instanceof Error) return e.message;
  return String(e);
}

export const INPUT_CLS =
  "w-full rounded-lg bg-slate-950 border border-slate-800 px-3.5 py-2 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-cyan-500 transition-colors";

export const BTN_SECONDARY =
  "inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 disabled:opacity-50 border border-slate-800 text-xs font-medium text-slate-200 cursor-pointer transition-colors whitespace-nowrap";

export const BTN_PRIMARY =
  "inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-cyan-600 hover:bg-cyan-500 disabled:opacity-50 text-xs font-semibold text-white cursor-pointer transition-colors whitespace-nowrap";

export const BTN_DANGER =
  "inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-rose-600 hover:bg-rose-500 disabled:opacity-50 text-xs font-medium text-white cursor-pointer transition-colors whitespace-nowrap";

export const CARD_CLS = "surface-card p-5";
