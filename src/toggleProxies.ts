import * as vscode from "vscode";

const STATE_KEY_PROXY_CYCLE_INDEX = "vsxdt.proxyCycleIndex";

const COLOR_NO_PROXY = "#9e9e9e";
const COLOR_SYSTEM_PROXY = "#000000";

const DEFAULT_PROXY_COLORS = [
  "#4caf50",
  "#2196f3",
  "#ff9800",
  "#e91e63",
  "#9c27b0",
  "#00bcd4",
  "#ff5722",
  "#795548",
];

export type ProxyEntry = {
  url: string;
  color: string;
};

type ProxyMode =
  | { kind: "proxy"; entry: ProxyEntry; index: number }
  | { kind: "none" }
  | { kind: "system" };

let statusBarItem: vscode.StatusBarItem | undefined;

const PROXY_RING_SATURATION = 0.65;
const PROXY_RING_VALUE = 0.85;

function hsvToHex(h: number, s: number, v: number): string {
  const c = v * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = v - c;
  let r = 0;
  let g = 0;
  let b = 0;

  if (h < 60) {
    r = c;
    g = x;
  } else if (h < 120) {
    r = x;
    g = c;
  } else if (h < 180) {
    g = c;
    b = x;
  } else if (h < 240) {
    g = x;
    b = c;
  } else if (h < 300) {
    r = x;
    b = c;
  } else {
    r = c;
    b = x;
  }

  const toByte = (n: number) =>
    Math.round((n + m) * 255)
      .toString(16)
      .padStart(2, "0");

  return `#${toByte(r)}${toByte(g)}${toByte(b)}`;
}

/** Random hue with fixed saturation/brightness for status-bar rings. */
export function randomProxyColor(): string {
  return hsvToHex(Math.random() * 360, PROXY_RING_SATURATION, PROXY_RING_VALUE);
}

function isValidHexColor(raw: string): boolean {
  return /^#[0-9a-fA-F]{3}$/.test(raw) || /^#[0-9a-fA-F]{6}$/.test(raw);
}

function defaultColorForIndex(index: number): string {
  return DEFAULT_PROXY_COLORS[index % DEFAULT_PROXY_COLORS.length]!;
}

function normalizeColor(raw: unknown, fallback: string): string {
  if (typeof raw !== "string") {
    return fallback;
  }
  const color = raw.trim();
  if (!color) {
    return fallback;
  }
  if (/^#[0-9a-fA-F]{6}$/.test(color)) {
    return color.toLowerCase();
  }
  if (/^#[0-9a-fA-F]{3}$/.test(color)) {
    const r = color[1]!;
    const g = color[2]!;
    const b = color[3]!;
    return `#${r}${r}${g}${g}${b}${b}`.toLowerCase();
  }
  return fallback;
}

/** Settings line format: `http://host:port #rrggbb` (color optional). */
export function parseProxyLine(line: string, colorIndex: number): ProxyEntry | undefined {
  const trimmed = line.trim();
  if (!trimmed || trimmed === "[object Object]") {
    return undefined;
  }

  const withColor = trimmed.match(/^(.*?)\s+(#[0-9A-Fa-f]{3}|#[0-9A-Fa-f]{6})$/);
  if (withColor) {
    const url = withColor[1]!.trim();
    if (!url) {
      return undefined;
    }
    return {
      url,
      color: normalizeColor(withColor[2], defaultColorForIndex(colorIndex)),
    };
  }

  return {
    url: trimmed,
    color: defaultColorForIndex(colorIndex),
  };
}

function entriesFromProxyMap(map: Record<string, unknown>): ProxyEntry[] {
  const entries: ProxyEntry[] = [];
  for (const [key, value] of Object.entries(map)) {
    const url = key.trim();
    if (!url || url === "[object Object]") {
      continue;
    }
    entries.push({
      url,
      color: normalizeColor(value, defaultColorForIndex(entries.length)),
    });
  }
  return entries;
}

function isCleanProxyMap(raw: unknown): raw is Record<string, string> {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return false;
  }
  return Object.entries(raw as Record<string, unknown>).every(
    ([key, value]) => key.trim().length > 0 && typeof value === "string"
  );
}

/**
 * Reads `vsxdt.proxyList` as an address→color map (Settings object UI),
 * or legacy array of strings / `{ url, color }` objects.
 */
export function getProxyEntries(): ProxyEntry[] {
  const raw = vscode.workspace.getConfiguration("vsxdt").get<unknown>("proxyList", {});

  if (Array.isArray(raw)) {
    const entries: ProxyEntry[] = [];
    for (const item of raw) {
      if (typeof item === "string") {
        const parsed = parseProxyLine(item, entries.length);
        if (parsed) {
          entries.push(parsed);
        }
        continue;
      }
      if (item && typeof item === "object") {
        const obj = item as { url?: unknown; color?: unknown };
        const url = typeof obj.url === "string" ? obj.url.trim() : "";
        if (!url) {
          continue;
        }
        entries.push({
          url,
          color: normalizeColor(obj.color, defaultColorForIndex(entries.length)),
        });
      }
    }
    return entries;
  }

  if (raw && typeof raw === "object") {
    return entriesFromProxyMap(raw as Record<string, unknown>);
  }

  return [];
}

/** Persist as address→color object so Settings shows Item/Value + Add Item. */
export async function updateProxyListSetting(entries: ProxyEntry[]): Promise<void> {
  const map: Record<string, string> = {};
  let i = 0;
  for (const e of entries) {
    const url = e.url.trim();
    if (!url) {
      continue;
    }
    map[url] = normalizeColor(e.color, randomProxyColor());
    i += 1;
  }

  await vscode.workspace
    .getConfiguration("vsxdt")
    .update("proxyList", map, vscode.ConfigurationTarget.Global);
}

let fillingProxyListColors = false;

/** Fill empty proxy colors after Settings "Add Item" (random hue, fixed sat/brightness). */
export async function ensureProxyListColors(): Promise<void> {
  if (fillingProxyListColors) {
    return;
  }

  const config = vscode.workspace.getConfiguration("vsxdt");
  const raw = config.get<unknown>("proxyList", {});
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return;
  }

  const map = raw as Record<string, unknown>;
  const updated: Record<string, string> = {};
  let changed = false;

  for (const [key, value] of Object.entries(map)) {
    const url = key.trim();
    if (!url || url === "[object Object]") {
      continue;
    }

    const color = typeof value === "string" ? value.trim() : "";
    if (!color || !isValidHexColor(color)) {
      updated[url] = randomProxyColor();
      changed = true;
    } else {
      updated[url] = normalizeColor(color, randomProxyColor());
    }
  }

  if (!changed) {
    return;
  }

  fillingProxyListColors = true;
  try {
    await config.update("proxyList", updated, vscode.ConfigurationTarget.Global);
  } finally {
    fillingProxyListColors = false;
  }
}

/** Normalize legacy array / mixed shapes into an address→color map. */
export async function migrateProxyListSetting(): Promise<void> {
  const raw = vscode.workspace.getConfiguration("vsxdt").get<unknown>("proxyList", {});
  if (isCleanProxyMap(raw)) {
    return;
  }

  const empty =
    raw === undefined ||
    raw === null ||
    (Array.isArray(raw) && raw.length === 0) ||
    (typeof raw === "object" && !Array.isArray(raw) && Object.keys(raw as object).length === 0);

  if (empty) {
    if (!isCleanProxyMap(raw)) {
      await updateProxyListSetting([]);
    }
    return;
  }

  await updateProxyListSetting(getProxyEntries());
}

function shortProxyLabel(url: string): string {
  try {
    const parsed = new URL(url);
    const host = parsed.host || parsed.pathname;
    return host || url;
  } catch {
    return url.length > 28 ? `${url.slice(0, 25)}…` : url;
  }
}

function readHttpProxy(): string {
  const value = vscode.workspace.getConfiguration("http").get<string>("proxy", "");
  return typeof value === "string" ? value.trim() : "";
}

function readProxySupport(): string {
  return vscode.workspace.getConfiguration("http").get<string>("proxySupport", "override") ?? "override";
}

function resolveCurrentMode(entries: ProxyEntry[]): ProxyMode {
  const proxy = readHttpProxy();
  const support = readProxySupport();

  if (support === "off") {
    return { kind: "none" };
  }

  if (proxy) {
    const index = entries.findIndex((e) => e.url === proxy);
    if (index >= 0) {
      return { kind: "proxy", entry: entries[index]!, index };
    }
    return {
      kind: "proxy",
      entry: { url: proxy, color: defaultColorForIndex(0) },
      index: -1,
    };
  }

  return { kind: "system" };
}

function applyStatusBar(mode: ProxyMode): void {
  if (!statusBarItem) {
    return;
  }

  switch (mode.kind) {
    case "none":
      statusBarItem.text = "$(circle-outline) no proxy";
      statusBarItem.color = COLOR_NO_PROXY;
      statusBarItem.tooltip = "DevTools proxy: direct (no proxy). Click or Alt+Shift+P to cycle.";
      break;
    case "system":
      statusBarItem.text = "$(circle-outline) system";
      statusBarItem.color = COLOR_SYSTEM_PROXY;
      statusBarItem.tooltip =
        "DevTools proxy: system proxy (empty http.proxy, proxySupport on). Click or Alt+Shift+P to cycle.";
      break;
    case "proxy":
      statusBarItem.text = `$(circle-outline) ${shortProxyLabel(mode.entry.url)}`;
      statusBarItem.color = mode.entry.color;
      statusBarItem.tooltip = `DevTools proxy: ${mode.entry.url}. Click or Alt+Shift+P to cycle.`;
      break;
  }

  statusBarItem.show();
}

async function applyMode(mode: ProxyMode): Promise<void> {
  const http = vscode.workspace.getConfiguration("http");

  switch (mode.kind) {
    case "none":
      await http.update("proxy", "", vscode.ConfigurationTarget.Global);
      await http.update("proxySupport", "off", vscode.ConfigurationTarget.Global);
      break;
    case "system":
      await http.update("proxy", "", vscode.ConfigurationTarget.Global);
      await http.update("proxySupport", "override", vscode.ConfigurationTarget.Global);
      break;
    case "proxy":
      await http.update("proxy", mode.entry.url, vscode.ConfigurationTarget.Global);
      await http.update("proxySupport", "override", vscode.ConfigurationTarget.Global);
      break;
  }
}

export function getIncludeSystemProxy(): boolean {
  return vscode.workspace.getConfiguration("vsxdt").get<boolean>("includeSystemProxy", false) === true;
}

function cycleStateCount(entryCount: number, includeSystem: boolean): number {
  // n proxies + no-proxy (+ system)
  return entryCount + 1 + (includeSystem ? 1 : 0);
}

function modeAtCycleIndex(
  entries: ProxyEntry[],
  idx: number,
  includeSystem: boolean
): ProxyMode {
  const n = entries.length;
  if (idx < n) {
    return { kind: "proxy", entry: entries[idx]!, index: idx };
  }
  if (idx === n) {
    return { kind: "none" };
  }
  if (includeSystem) {
    return { kind: "system" };
  }
  return { kind: "none" };
}

/** Refresh the permanent status-bar ring from current VS Code http settings. */
export function refreshProxyStatusBar(): void {
  applyStatusBar(resolveCurrentMode(getProxyEntries()));
}

export function registerProxyStatusBar(context: vscode.ExtensionContext): void {
  statusBarItem = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Right, 100);
  statusBarItem.name = "DevTools Proxy";
  statusBarItem.command = "vsxdt.toggleProxies";
  context.subscriptions.push(statusBarItem);

  refreshProxyStatusBar();

  context.subscriptions.push(
    vscode.workspace.onDidChangeConfiguration((e) => {
      if (e.affectsConfiguration("vsxdt.proxyList")) {
        void ensureProxyListColors().finally(() => refreshProxyStatusBar());
        return;
      }
      if (
        e.affectsConfiguration("vsxdt.includeSystemProxy") ||
        e.affectsConfiguration("http.proxy") ||
        e.affectsConfiguration("http.proxySupport")
      ) {
        refreshProxyStatusBar();
      }
    })
  );
}

/**
 * Advances through `vsxdt.proxyList`, then no proxy, then (optional) system proxy, then repeats.
 */
export async function toggleProxies(context: vscode.ExtensionContext): Promise<void> {
  const entries = getProxyEntries();
  const n = entries.length;

  if (n === 0) {
    void vscode.window.showWarningMessage(
      "DevTools: add proxies via “DevTools: Manage Proxy List” (or vsxdt.proxyList) before cycling.",
      "Manage Proxy List"
    ).then((choice) => {
      if (choice === "Manage Proxy List") {
        void vscode.commands.executeCommand("vsxdt.manageProxies");
      }
    });
    refreshProxyStatusBar();
    return;
  }

  const includeSystem = getIncludeSystemProxy();
  const states = cycleStateCount(n, includeSystem);
  let idx = context.globalState.get<number>(STATE_KEY_PROXY_CYCLE_INDEX, 0);
  idx = Number.isFinite(idx) ? Math.abs(Math.trunc(idx)) % states : 0;

  const mode = modeAtCycleIndex(entries, idx, includeSystem);
  await applyMode(mode);
  await context.globalState.update(STATE_KEY_PROXY_CYCLE_INDEX, (idx + 1) % states);

  applyStatusBar(mode);
}
