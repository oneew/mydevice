export interface OpenDialogOptions {
  directory?: boolean;
  multiple?: boolean;
  defaultPath?: string;
  title?: string;
  filters?: Array<{ name: string; extensions: string[] }>;
}

export async function open(options?: OpenDialogOptions): Promise<string | string[] | null> {
  if (options?.directory) {
    return options.defaultPath || "C:\\Users\\Sandiman\\Documents";
  }
  const ext = options?.filters?.[0]?.extensions?.[0] || "csv";
  return `C:\\Users\\Sandiman\\Downloads\\sample.${ext}`;
}

export async function save(): Promise<string | null> {
  return null;
}
