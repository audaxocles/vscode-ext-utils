import { execFile } from 'child_process';
import { promisify } from 'util';
import { PortEntry } from './config';

const pexecFile = promisify(execFile);

export interface PortInfo {
  port: number;
  name: string | null;
  pid: number | null;
  processName: string | null;
}

export async function getPortInfo(entries: PortEntry[]): Promise<PortInfo[]> {
  if (entries.length === 0) return [];
  const portToPid = process.platform === 'win32'
    ? await listenersWindows()
    : await listenersUnix();

  const uniquePids = Array.from(new Set([...portToPid.values()]));
  const names = await Promise.all(uniquePids.map(async (pid) => [pid, await getProcessName(pid)] as const));
  const nameMap = new Map(names);

  return entries.map((entry) => {
    const pid = portToPid.get(entry.port) ?? null;
    return {
      port: entry.port,
      name: entry.name ?? null,
      pid,
      processName: pid != null ? nameMap.get(pid) ?? null : null,
    };
  });
}

async function listenersWindows(): Promise<Map<number, number>> {
  const result = new Map<number, number>();
  try {
    const { stdout } = await pexecFile('netstat', ['-ano'], { maxBuffer: 8 * 1024 * 1024 });
    for (const line of stdout.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed.startsWith('TCP')) continue;
      const parts = trimmed.split(/\s+/);
      if (parts.length < 5) continue;
      const [, local, , state, pidStr] = parts;
      if (state !== 'LISTENING') continue;
      const portMatch = local.match(/:(\d+)$/);
      if (!portMatch) continue;
      const port = parseInt(portMatch[1], 10);
      const pid = parseInt(pidStr, 10);
      if (!Number.isFinite(port) || !Number.isFinite(pid)) continue;
      if (!result.has(port)) result.set(port, pid);
    }
  } catch {
    // netstat failed; return empty
  }
  return result;
}

async function listenersUnix(): Promise<Map<number, number>> {
  const result = new Map<number, number>();
  try {
    const { stdout } = await pexecFile('lsof', ['-nP', '-iTCP', '-sTCP:LISTEN', '-F', 'pn'], { maxBuffer: 8 * 1024 * 1024 });
    let currentPid: number | null = null;
    for (const line of stdout.split('\n')) {
      if (line.startsWith('p')) {
        currentPid = parseInt(line.slice(1), 10);
      } else if (line.startsWith('n') && currentPid != null) {
        const m = line.match(/:(\d+)$/);
        if (m) {
          const port = parseInt(m[1], 10);
          if (Number.isFinite(port) && !result.has(port)) result.set(port, currentPid);
        }
      }
    }
  } catch {
    // lsof not installed or failed
  }
  return result;
}

async function getProcessName(pid: number): Promise<string | null> {
  if (!Number.isInteger(pid) || pid <= 0) return null;
  try {
    if (process.platform === 'win32') {
      const { stdout } = await pexecFile('tasklist', ['/FI', `PID eq ${pid}`, '/FO', 'CSV', '/NH']);
      const m = stdout.match(/^"([^"]+)"/);
      return m ? m[1] : null;
    } else {
      const { stdout } = await pexecFile('ps', ['-p', String(pid), '-o', 'comm=']);
      return stdout.trim() || null;
    }
  } catch {
    return null;
  }
}

export async function killPid(pid: number): Promise<void> {
  if (!Number.isInteger(pid) || pid <= 0) {
    throw new Error(`Invalid PID: ${pid}`);
  }
  if (process.platform === 'win32') {
    await pexecFile('taskkill', ['/F', '/PID', String(pid)]);
  } else {
    await pexecFile('kill', ['-9', String(pid)]);
  }
}
