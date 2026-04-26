import * as vscode from 'vscode';
import { getPortInfo, killPid } from './ports';
import { readConfig } from './config';

export class PortsViewProvider implements vscode.WebviewViewProvider {
  public static readonly viewType = 'vscodeUtils.ports';
  private view?: vscode.WebviewView;

  resolveWebviewView(webviewView: vscode.WebviewView): void {
    this.view = webviewView;
    webviewView.webview.options = { enableScripts: true };
    webviewView.webview.html = this.getHtml(webviewView.webview);

    webviewView.webview.onDidReceiveMessage(async (msg) => {
      if (msg.type === 'refresh') {
        await this.refresh();
      } else if (msg.type === 'kill' && typeof msg.pid === 'number') {
        await this.handleKill(msg.pid);
      } else if (msg.type === 'openConfig') {
        await vscode.commands.executeCommand('vscodeUtils.openConfig');
      }
    });

    webviewView.onDidChangeVisibility(() => {
      if (webviewView.visible) void this.refresh();
    });

    void this.refresh();
  }

  public async refresh(): Promise<void> {
    if (!this.view) return;
    const cfg = readConfig();
    const info = await getPortInfo(cfg.ports);
    this.view.webview.postMessage({ type: 'data', ports: info, hasConfig: cfg.ports.length > 0 });
  }

  private async handleKill(pid: number): Promise<void> {
    const choice = await vscode.window.showWarningMessage(
      `Kill process ${pid}?`,
      { modal: true },
      'Kill',
    );
    if (choice !== 'Kill') return;
    try {
      await killPid(pid);
      vscode.window.showInformationMessage(`Killed PID ${pid}`);
    } catch (err) {
      vscode.window.showErrorMessage(`Failed to kill PID ${pid}: ${(err as Error).message}`);
    }
    await this.refresh();
  }

  private getHtml(webview: vscode.Webview): string {
    const nonce = getNonce();
    const csp = `default-src 'none'; style-src ${webview.cspSource} 'unsafe-inline'; script-src 'nonce-${nonce}';`;
    return `<!DOCTYPE html>
<html>
<head>
<meta charset="UTF-8" />
<meta http-equiv="Content-Security-Policy" content="${csp}" />
<style>
  body { font-family: var(--vscode-font-family); font-size: var(--vscode-font-size); color: var(--vscode-foreground); padding: 8px; }
  table { width: 100%; border-collapse: collapse; }
  th, td { text-align: left; padding: 4px 6px; border-bottom: 1px solid var(--vscode-panel-border); vertical-align: middle; }
  th { font-weight: 600; opacity: 0.8; }
  .free { opacity: 0.5; }
  .empty { padding: 12px; opacity: 0.7; }
  button { background: var(--vscode-button-background); color: var(--vscode-button-foreground); border: none; padding: 3px 10px; cursor: pointer; border-radius: 2px; }
  button:hover { background: var(--vscode-button-hoverBackground); }
  button:disabled { opacity: 0.4; cursor: default; }
  a { color: var(--vscode-textLink-foreground); cursor: pointer; }
  code { background: var(--vscode-textBlockQuote-background); padding: 1px 4px; border-radius: 2px; }
</style>
</head>
<body>
  <div id="content"></div>
<script nonce="${nonce}">
  const vscode = acquireVsCodeApi();
  const root = document.getElementById('content');

  function el(tag, opts) {
    const e = document.createElement(tag);
    if (opts) {
      if (opts.text != null) e.textContent = String(opts.text);
      if (opts.cls) e.className = opts.cls;
      if (opts.attrs) for (const k in opts.attrs) e.setAttribute(k, opts.attrs[k]);
      if (opts.children) for (const c of opts.children) if (c != null) e.appendChild(c);
    }
    return e;
  }

  function clear(n) { while (n.firstChild) n.removeChild(n.firstChild); }

  function renderEmptyConfig() {
    clear(root);
    const div = el('div', { cls: 'empty' });
    div.appendChild(document.createTextNode('No ports configured. Add a '));
    div.appendChild(el('code', { text: '.vscode-utils.json' }));
    div.appendChild(document.createTextNode(' with '));
    div.appendChild(el('code', { text: '{"ports":[{"port":3000,"name":"frontend"}]}' }));
    div.appendChild(document.createTextNode(' at the workspace root. '));
    const link = el('a', { text: 'Create / open' });
    link.addEventListener('click', () => vscode.postMessage({ type: 'openConfig' }));
    div.appendChild(link);
    root.appendChild(div);
  }

  function renderPorts(ports) {
    clear(root);
    if (ports.length === 0) {
      root.appendChild(el('div', { cls: 'empty', text: 'No ports listed in config.' }));
      return;
    }
    const anyNamed = ports.some(p => p.name);
    const headerCells = [el('th', { text: 'Port' })];
    if (anyNamed) headerCells.push(el('th', { text: 'Name' }));
    headerCells.push(el('th', { text: 'PID' }), el('th'));
    const thead = el('thead', { children: [el('tr', { children: headerCells })] });
    const tbody = el('tbody');
    for (const p of ports) {
      const inUse = p.pid != null;
      const pidCell = el('td');
      if (inUse) {
        const label = p.processName ? (p.pid + ' (' + p.processName + ')') : String(p.pid);
        pidCell.textContent = label;
      } else {
        pidCell.appendChild(el('span', { cls: 'free', text: 'free' }));
      }
      const btn = el('button', { text: 'Kill' });
      if (inUse) {
        btn.addEventListener('click', () => vscode.postMessage({ type: 'kill', pid: p.pid }));
      } else {
        btn.disabled = true;
      }
      const cells = [el('td', { text: String(p.port) })];
      if (anyNamed) cells.push(el('td', { cls: p.name ? '' : 'free', text: p.name || '—' }));
      cells.push(pidCell, el('td', { children: [btn] }));
      tbody.appendChild(el('tr', { children: cells }));
    }
    root.appendChild(el('table', { children: [thead, tbody] }));
  }

  window.addEventListener('message', (event) => {
    const msg = event.data;
    if (msg.type !== 'data') return;
    if (!msg.hasConfig) renderEmptyConfig();
    else renderPorts(msg.ports);
  });

  vscode.postMessage({ type: 'refresh' });
</script>
</body>
</html>`;
  }
}

function getNonce(): string {
  let text = '';
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  for (let i = 0; i < 32; i++) text += chars.charAt(Math.floor(Math.random() * chars.length));
  return text;
}
