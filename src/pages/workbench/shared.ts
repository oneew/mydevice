export function errText(e: unknown): string {
  if (typeof e === "string") return e;
  if (e instanceof Error) return e.message;
  return String(e);
}

export const INPUT_CLS =
  "w-full rounded-md bg-slate-950/70 border border-slate-800 px-3 py-2 text-xs text-slate-100 placeholder:text-slate-600 focus:outline-none focus:border-cyan-600/70";

export const BTN_SECONDARY =
  "flex items-center gap-1.5 px-3 py-2 rounded-md bg-slate-900 hover:bg-slate-800 disabled:opacity-50 border border-slate-700 text-xs font-medium text-slate-200 cursor-pointer transition";

export const BTN_PRIMARY =
  "flex items-center gap-1.5 px-3.5 py-2 rounded-md bg-cyan-600 hover:bg-cyan-500 disabled:opacity-50 text-xs font-semibold text-white cursor-pointer transition";

export const BTN_DANGER =
  "flex items-center gap-1.5 px-3 py-2 rounded-md bg-rose-600/90 hover:bg-rose-600 disabled:opacity-50 border border-rose-500/40 text-xs font-medium text-white cursor-pointer transition";

export const CARD_CLS = "rounded-md bg-slate-900 border border-slate-800 p-4";
