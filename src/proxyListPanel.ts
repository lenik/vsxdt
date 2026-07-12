import * as vscode from "vscode";
import {
  getIncludeSystemProxy,
  getProxyEntries,
  randomProxyColor,
  refreshProxyStatusBar,
  updateProxyListSetting,
  type ProxyEntry,
} from "./toggleProxies";

function toHexColor(raw: string, fallback: string): string {
  const value = raw.trim();
  if (/^#[0-9a-fA-F]{6}$/.test(value)) {
    return value.toLowerCase();
  }
  if (/^#[0-9a-fA-F]{3}$/.test(value)) {
    const r = value[1]!;
    const g = value[2]!;
    const b = value[3]!;
    return `#${r}${r}${g}${g}${b}${b}`.toLowerCase();
  }
  return fallback;
}

export async function saveProxyEntries(
  entries: ProxyEntry[],
  includeSystemProxy?: boolean
): Promise<void> {
  const cleaned = entries
    .map((e, i) => ({
      url: e.url.trim(),
      color: toHexColor(e.color, randomProxyColor()),
    }))
    .filter((e) => e.url.length > 0);

  await updateProxyListSetting(cleaned);

  if (typeof includeSystemProxy === "boolean") {
    await vscode.workspace
      .getConfiguration("vsxdt")
      .update("includeSystemProxy", includeSystemProxy, vscode.ConfigurationTarget.Global);
  }

  refreshProxyStatusBar();
}

type PanelState = {
  entries: ProxyEntry[];
  includeSystemProxy: boolean;
};

/**
 * Webview GUI for CRUD on vsxdt.proxyList with a native color picker.
 * VS Code Settings UI cannot render object-array + color controls.
 */
export class ProxyListPanel {
  private panel: vscode.WebviewPanel | undefined;
  private configListener: vscode.Disposable | undefined;

  public show(_context: vscode.ExtensionContext): void {
    if (this.panel) {
      this.panel.reveal(vscode.ViewColumn.Active);
      this.postState();
      return;
    }

    this.panel = vscode.window.createWebviewPanel(
      "vsxdtProxyList",
      "DevTools: Proxy List",
      vscode.ViewColumn.Active,
      {
        enableScripts: true,
        retainContextWhenHidden: true,
      }
    );

    this.panel.webview.html = this.getHtml();

    this.panel.webview.onDidReceiveMessage(async (msg) => {
      if (!msg || typeof msg !== "object") {
        return;
      }

      if (msg.type === "ready") {
        this.postState();
        return;
      }

      if (msg.type === "save") {
        const raw = Array.isArray(msg.entries) ? msg.entries : [];
        const entries: ProxyEntry[] = raw.map((item: unknown, i: number) => {
          const obj = item && typeof item === "object" ? (item as Record<string, unknown>) : {};
          return {
            url: typeof obj.url === "string" ? obj.url : "",
            color:
              typeof obj.color === "string"
                ? obj.color
                : randomProxyColor(),
          };
        });
        const includeSystemProxy = msg.includeSystemProxy === true;

        try {
          await saveProxyEntries(entries, includeSystemProxy);
          this.postMessage({ type: "saved", ok: true, ...this.readState() });
        } catch (err) {
          this.postMessage({
            type: "saved",
            ok: false,
            error: err instanceof Error ? err.message : String(err),
            ...this.readState(),
          });
        }
      }
    });

    this.configListener = vscode.workspace.onDidChangeConfiguration((e) => {
      if (
        (e.affectsConfiguration("vsxdt.proxyList") ||
          e.affectsConfiguration("vsxdt.includeSystemProxy")) &&
        this.panel
      ) {
        this.postState();
      }
    });

    this.panel.onDidDispose(() => {
      this.panel = undefined;
      this.configListener?.dispose();
      this.configListener = undefined;
    });
  }

  private readState(): PanelState {
    return {
      entries: getProxyEntries(),
      includeSystemProxy: getIncludeSystemProxy(),
    };
  }

  private postState(): void {
    this.postMessage({ type: "load", ...this.readState() });
  }

  private postMessage(message: unknown): void {
    void this.panel?.webview.postMessage(message);
  }

  private getHtml(): string {
    return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>Proxy List</title>
<style>
  :root {
    color-scheme: light dark;
  }
  body {
    font-family: var(--vscode-font-family);
    font-size: var(--vscode-font-size);
    color: var(--vscode-foreground);
    background: var(--vscode-editor-background);
    margin: 0;
    padding: 16px 20px 28px;
  }
  h1 {
    font-size: 1.25rem;
    font-weight: 600;
    margin: 0 0 6px;
  }
  .hint {
    color: var(--vscode-descriptionForeground);
    margin: 0 0 16px;
    line-height: 1.4;
  }
  .toolbar {
    display: flex;
    gap: 8px;
    flex-wrap: wrap;
    align-items: center;
    margin-bottom: 12px;
  }
  .option {
    display: flex;
    align-items: center;
    gap: 8px;
    margin: 0 0 14px;
    user-select: none;
  }
  .option input {
    width: 1rem;
    height: 1rem;
    accent-color: var(--vscode-checkbox-background, var(--vscode-focusBorder));
  }
  button {
    font: inherit;
    cursor: pointer;
    border: 1px solid var(--vscode-button-border, transparent);
    border-radius: 2px;
    padding: 5px 12px;
    background: var(--vscode-button-background);
    color: var(--vscode-button-foreground);
  }
  button:hover {
    background: var(--vscode-button-hoverBackground);
  }
  button.secondary {
    background: var(--vscode-button-secondaryBackground);
    color: var(--vscode-button-secondaryForeground);
  }
  button.secondary:hover {
    background: var(--vscode-button-secondaryHoverBackground);
  }
  button.icon {
    padding: 4px 8px;
    min-width: 2rem;
  }
  button:disabled {
    opacity: 0.5;
    cursor: default;
  }
  table {
    width: 100%;
    border-collapse: collapse;
  }
  th, td {
    text-align: left;
    padding: 8px 6px;
    border-bottom: 1px solid var(--vscode-widget-border, rgba(127,127,127,0.35));
    vertical-align: middle;
  }
  th {
    color: var(--vscode-descriptionForeground);
    font-weight: 600;
    font-size: 0.85em;
  }
  .col-color { width: 4.5rem; }
  .col-actions { width: 9rem; white-space: nowrap; }
  input[type="text"] {
    width: 100%;
    box-sizing: border-box;
    font: inherit;
    color: var(--vscode-input-foreground);
    background: var(--vscode-input-background);
    border: 1px solid var(--vscode-input-border, transparent);
    padding: 4px 8px;
    border-radius: 2px;
  }
  input[type="text"]:focus {
    outline: 1px solid var(--vscode-focusBorder);
  }
  input[type="color"] {
    width: 2.4rem;
    height: 2rem;
    padding: 0;
    border: 1px solid var(--vscode-input-border, transparent);
    background: transparent;
    cursor: pointer;
  }
  .url-cell {
    display: flex;
    align-items: center;
    gap: 8px;
  }
  .url-cell input.url {
    flex: 1;
    min-width: 0;
  }
  .ring {
    flex: 0 0 auto;
    display: inline-block;
    width: 1rem;
    height: 1rem;
    border-radius: 50%;
    border: 2px solid currentColor;
    box-sizing: border-box;
  }
  .empty {
    color: var(--vscode-descriptionForeground);
    padding: 20px 0;
  }
  .status {
    margin-top: 12px;
    min-height: 1.2em;
    color: var(--vscode-descriptionForeground);
  }
  .status.ok { color: var(--vscode-testing-iconPassed, #4caf50); }
  .status.err { color: var(--vscode-errorForeground); }
  .actions {
    display: flex;
    gap: 4px;
  }
</style>
</head>
<body>
  <h1>Proxy List</h1>
  <p class="hint">
    Add, edit, reorder, or remove proxies. Each color is shown as the status-bar ring when that proxy is active.
    Saved to Settings as an address→color map (<strong>Item</strong> = address, <strong>Value</strong> = hex color).
  </p>
  <label class="option">
    <input type="checkbox" id="includeSystem" />
    <span>Include system proxy in the list</span>
  </label>
  <div class="toolbar">
    <button type="button" id="add">Add proxy</button>
    <button type="button" class="secondary" id="save">Save</button>
    <button type="button" class="secondary" id="reload">Reload</button>
  </div>
  <table>
    <thead>
      <tr>
        <th class="col-color">Color</th>
        <th>Proxy URL</th>
        <th class="col-actions">Actions</th>
      </tr>
    </thead>
    <tbody id="rows"></tbody>
  </table>
  <div id="empty" class="empty" hidden>No proxies yet. Click “Add proxy”.</div>
  <div id="status" class="status"></div>
<script>
  const vscode = acquireVsCodeApi();
  const RING_SATURATION = 0.65;
  const RING_VALUE = 0.85;
  let entries = [];

  function randomProxyColor() {
    const hue = Math.random() * 360;
    const c = RING_VALUE * RING_SATURATION;
    const x = c * (1 - Math.abs(((hue / 60) % 2) - 1));
    const m = RING_VALUE - c;
    let r = 0, g = 0, b = 0;
    if (hue < 60) { r = c; g = x; }
    else if (hue < 120) { r = x; g = c; }
    else if (hue < 180) { g = c; b = x; }
    else if (hue < 240) { g = x; b = c; }
    else if (hue < 300) { r = x; b = c; }
    else { r = c; b = x; }
    const toByte = (n) => Math.round((n + m) * 255).toString(16).padStart(2, '0');
    return '#' + toByte(r) + toByte(g) + toByte(b);
  }

  const rowsEl = document.getElementById('rows');
  const emptyEl = document.getElementById('empty');
  const statusEl = document.getElementById('status');
  const includeSystemEl = document.getElementById('includeSystem');

  function setStatus(text, kind) {
    statusEl.textContent = text || '';
    statusEl.className = 'status' + (kind ? ' ' + kind : '');
  }

  function readDom() {
    const next = [];
    for (const tr of rowsEl.querySelectorAll('tr')) {
      const url = tr.querySelector('input.url').value;
      const color = tr.querySelector('input.color').value;
      next.push({ url, color });
    }
    entries = next;
    return next;
  }

  function render() {
    rowsEl.innerHTML = '';
    emptyEl.hidden = entries.length > 0;
    entries.forEach((entry, index) => {
      const tr = document.createElement('tr');
      tr.innerHTML =
        '<td class="col-color">' +
          '<input class="color" type="color" value="' + escapeAttr(entry.color) + '" title="Ring color" />' +
        '</td>' +
        '<td><div class="url-cell">' +
          '<span class="ring" style="color:' + escapeAttr(entry.color) + '"></span>' +
          '<input class="url" type="text" placeholder="http://127.0.0.1:8080" value="' + escapeAttr(entry.url) + '" />' +
        '</div></td>' +
        '<td class="col-actions"><div class="actions">' +
          '<button type="button" class="secondary icon" data-act="up" title="Move up" ' + (index === 0 ? 'disabled' : '') + '>↑</button>' +
          '<button type="button" class="secondary icon" data-act="down" title="Move down" ' + (index === entries.length - 1 ? 'disabled' : '') + '>↓</button>' +
          '<button type="button" class="secondary icon" data-act="del" title="Remove">✕</button>' +
        '</div></td>';

      const colorInput = tr.querySelector('input.color');
      const ring = tr.querySelector('.ring');
      colorInput.addEventListener('input', () => {
        ring.style.color = colorInput.value;
      });

      tr.querySelector('[data-act="up"]').addEventListener('click', () => {
        readDom();
        if (index <= 0) return;
        const tmp = entries[index - 1];
        entries[index - 1] = entries[index];
        entries[index] = tmp;
        render();
      });
      tr.querySelector('[data-act="down"]').addEventListener('click', () => {
        readDom();
        if (index >= entries.length - 1) return;
        const tmp = entries[index + 1];
        entries[index + 1] = entries[index];
        entries[index] = tmp;
        render();
      });
      tr.querySelector('[data-act="del"]').addEventListener('click', () => {
        readDom();
        entries.splice(index, 1);
        render();
      });

      rowsEl.appendChild(tr);
    });
  }

  function escapeAttr(s) {
    return String(s).replace(/&/g,'&amp;').replace(/"/g,'&quot;').replace(/</g,'&lt;');
  }

  document.getElementById('add').addEventListener('click', () => {
    readDom();
    entries.push({
      url: '',
      color: randomProxyColor()
    });
    render();
    const last = rowsEl.querySelector('tr:last-child input.url');
    if (last) last.focus();
  });

  document.getElementById('save').addEventListener('click', () => {
    const list = readDom();
    setStatus('Saving…');
    vscode.postMessage({
      type: 'save',
      entries: list,
      includeSystemProxy: includeSystemEl.checked
    });
  });

  document.getElementById('reload').addEventListener('click', () => {
    setStatus('Reloading…');
    vscode.postMessage({ type: 'ready' });
  });

  window.addEventListener('message', (event) => {
    const msg = event.data;
    if (!msg || typeof msg !== 'object') return;
    if (msg.type === 'load' || (msg.type === 'saved' && msg.ok)) {
      entries = Array.isArray(msg.entries) ? msg.entries.map((e) => ({
        url: e.url || '',
        color: e.color || randomProxyColor()
      })) : [];
      includeSystemEl.checked = msg.includeSystemProxy === true;
      render();
      if (msg.type === 'saved') setStatus('Saved to user settings.', 'ok');
      else setStatus('');
    } else if (msg.type === 'saved' && !msg.ok) {
      setStatus(msg.error || 'Save failed.', 'err');
    }
  });

  vscode.postMessage({ type: 'ready' });
</script>
</body>
</html>`;
  }
}
