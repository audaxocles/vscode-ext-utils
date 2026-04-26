# vscode-ext-utils

Personal VSCode extension with utility tools.

## Features

### Ports panel

Lists configured ports with the PID holding each one and a kill button. Adds a **Utils** icon to the activity bar.

Configure via a `.vscode-utils.json` file at the workspace root:

```json
{
  "ports": [
    { "port": 3000, "name": "frontend" },
    { "port": 5173, "name": "vite" },
    8080
  ]
}
```

Entries can be a bare port number or an object with `port` and optional `name`. The **Name** column appears whenever any entry has one.

## Install

```sh
code --install-extension vscode-ext-utils-0.0.1.vsix
```

Use `--force` to overwrite an existing install.

## Develop

```sh
npm install
npm run compile        # one-shot build
npm run watch          # rebuild on save
```

Press **F5** in VSCode to launch an Extension Development Host.

## Package

```sh
npx @vscode/vsce package --allow-missing-repository --skip-license
```
