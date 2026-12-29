export type UnlistenFn = () => void;

export interface Event<T> {
  event: string;
  id: number;
  payload: T;
}

export type EventCallback<T> = (event: Event<T>) => void;

const listeners = new Map<string, Set<EventCallback<unknown>>>();
let nextId = 1;

export async function listen<T>(
  event: string,
  handler: EventCallback<T>
): Promise<UnlistenFn> {
  let set = listeners.get(event);
  if (!set) {
    set = new Set();
    listeners.set(event, set);
  }
  const cb = handler as EventCallback<unknown>;
  set.add(cb);
  return () => {
    set?.delete(cb);
  };
}

export async function once<T>(
  event: string,
  handler: EventCallback<T>
): Promise<UnlistenFn> {
  const unlisten = await listen<T>(event, (ev) => {
    unlisten();
    handler(ev);
  });
  return unlisten;
}

export async function emit<T>(event: string, payload?: T): Promise<void> {
  const set = listeners.get(event);
  if (!set) return;
  const ev: Event<T> = {
    event,
    id: nextId++,
    payload: payload as T,
  };
  for (const cb of Array.from(set)) {
    cb(ev as Event<unknown>);
  }
}
