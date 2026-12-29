import type { UnlistenFn } from "./tauri-event";

class MockWebviewWindow {
  readonly label: string;
  private maximized = false;
  private minimized = false;
  private visible = true;

  constructor(label: string) {
    this.label = label;
  }

  async isMaximized(): Promise<boolean> {
    return this.maximized;
  }

  async isMinimized(): Promise<boolean> {
    return this.minimized;
  }

  async isVisible(): Promise<boolean> {
    return this.visible;
  }

  async minimize(): Promise<void> {
    this.minimized = true;
  }

  async toggleMaximize(): Promise<void> {
    this.maximized = !this.maximized;
  }

  async close(): Promise<void> {
    // No-op in browser preview
  }

  async show(): Promise<void> {
    this.visible = true;
    this.minimized = false;
  }

  async hide(): Promise<void> {
    this.visible = false;
  }

  async onResized(handler: () => void): Promise<UnlistenFn> {
    window.addEventListener("resize", handler);
    return () => window.removeEventListener("resize", handler);
  }
}

export function getCurrentWebviewWindow(): MockWebviewWindow {
  const label = window.location.hash === "#widget" ? "widget" : "main";
  return new MockWebviewWindow(label);
}
