import * as vscode from 'vscode';
import * as fs from 'fs';
import * as path from 'path';

export interface PortEntry {
  port: number;
  name?: string;
}

export interface UtilsConfig {
  ports: PortEntry[];
}

const CONFIG_FILE = '.vscode-utils.json';

export function getConfigPath(): string | undefined {
  const folder = vscode.workspace.workspaceFolders?.[0];
  if (!folder) return undefined;
  return path.join(folder.uri.fsPath, CONFIG_FILE);
}

function isValidPort(n: unknown): n is number {
  return typeof n === 'number' && Number.isInteger(n) && n > 0 && n < 65536;
}

function coercePortEntry(item: unknown): PortEntry | null {
  if (isValidPort(item)) return { port: item };
  if (item && typeof item === 'object') {
    const obj = item as { port?: unknown; name?: unknown };
    if (isValidPort(obj.port)) {
      const name = typeof obj.name === 'string' && obj.name.trim() ? obj.name.trim() : undefined;
      return { port: obj.port, name };
    }
  }
  return null;
}

export function readConfig(): UtilsConfig {
  const empty: UtilsConfig = { ports: [] };
  const p = getConfigPath();
  if (!p || !fs.existsSync(p)) return empty;
  try {
    const raw = fs.readFileSync(p, 'utf8');
    const parsed = JSON.parse(raw);
    const ports = Array.isArray(parsed.ports)
      ? parsed.ports.map(coercePortEntry).filter((e: PortEntry | null): e is PortEntry => e !== null)
      : [];
    return { ports };
  } catch (err) {
    vscode.window.showErrorMessage(`Failed to parse ${CONFIG_FILE}: ${(err as Error).message}`);
    return empty;
  }
}

export function watchConfig(onChange: () => void): vscode.Disposable {
  const watcher = vscode.workspace.createFileSystemWatcher(`**/${CONFIG_FILE}`);
  watcher.onDidChange(onChange);
  watcher.onDidCreate(onChange);
  watcher.onDidDelete(onChange);
  return watcher;
}
