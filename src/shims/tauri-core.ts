import { mockInvoke } from "./mockBackend";

export async function invoke<T>(cmd: string, args?: Record<string, unknown>): Promise<T> {
  return (await mockInvoke(cmd, args)) as T;
}
