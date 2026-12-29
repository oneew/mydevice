export interface ActiveCaseContext {
  caseRef: string;
  examiner: string;
  organization: string;
}

const STORAGE_KEY = "sandidesk_active_case_v1";
export const CASE_CONTEXT_EVENT = "sandidesk://case-context-changed";

const EMPTY_CASE: ActiveCaseContext = {
  caseRef: "",
  examiner: "",
  organization: "",
};

function normalize(input: Partial<ActiveCaseContext> | null | undefined): ActiveCaseContext {
  return {
    caseRef: typeof input?.caseRef === "string" ? input.caseRef.slice(0, 120) : "",
    examiner: typeof input?.examiner === "string" ? input.examiner.slice(0, 120) : "",
    organization: typeof input?.organization === "string" ? input.organization.slice(0, 160) : "",
  };
}

export function loadActiveCase(): ActiveCaseContext {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...EMPTY_CASE };
    return normalize(JSON.parse(raw));
  } catch {
    return { ...EMPTY_CASE };
  }
}

export function saveActiveCase(ctx: ActiveCaseContext): ActiveCaseContext {
  const clean = normalize(ctx);
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(clean));
  } catch {
    // ignore storage quota errors
  }
  window.dispatchEvent(new CustomEvent<ActiveCaseContext>(CASE_CONTEXT_EVENT, { detail: clean }));
  return clean;
}

export function clearActiveCase(): ActiveCaseContext {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    // ignore
  }
  const clean = { ...EMPTY_CASE };
  window.dispatchEvent(new CustomEvent<ActiveCaseContext>(CASE_CONTEXT_EVENT, { detail: clean }));
  return clean;
}

export function hasActiveCase(ctx: ActiveCaseContext): boolean {
  return Boolean(ctx.caseRef.trim() || ctx.examiner.trim() || ctx.organization.trim());
}

export function onActiveCaseChange(listener: (ctx: ActiveCaseContext) => void): () => void {
  const handler = (event: Event) => {
    const custom = event as CustomEvent<ActiveCaseContext>;
    listener(normalize(custom.detail ?? loadActiveCase()));
  };
  const storageHandler = (event: StorageEvent) => {
    if (event.key === STORAGE_KEY) {
      listener(loadActiveCase());
    }
  };
  window.addEventListener(CASE_CONTEXT_EVENT, handler);
  window.addEventListener("storage", storageHandler);
  return () => {
    window.removeEventListener(CASE_CONTEXT_EVENT, handler);
    window.removeEventListener("storage", storageHandler);
  };
}
