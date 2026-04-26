import * as vscode from 'vscode';
import * as fs from 'fs';
import { PortsViewProvider } from './portsView';
import { getConfigPath, watchConfig } from './config';

export function activate(context: vscode.ExtensionContext): void {
  const portsProvider = new PortsViewProvider();

  context.subscriptions.push(
    vscode.window.registerWebviewViewProvider(PortsViewProvider.viewType, portsProvider),
    vscode.commands.registerCommand('vscodeUtils.refreshPorts', () => portsProvider.refresh()),
    vscode.commands.registerCommand('vscodeUtils.openConfig', openConfig),
    watchConfig(() => portsProvider.refresh()),
  );
}

export function deactivate(): void {
  // nothing
}

async function openConfig(): Promise<void> {
  const p = getConfigPath();
  if (!p) {
    vscode.window.showErrorMessage('Open a workspace folder first.');
    return;
  }
  if (!fs.existsSync(p)) {
    const sample = {
      ports: [
        { port: 3000, name: 'frontend' },
        { port: 5173, name: 'vite' },
        { port: 8080, name: 'api' },
      ],
    };
    fs.writeFileSync(p, JSON.stringify(sample, null, 2) + '\n', 'utf8');
  }
  const doc = await vscode.workspace.openTextDocument(p);
  await vscode.window.showTextDocument(doc);
}
