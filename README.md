# vsxdt

`vsxdt` is a VS Code extension for browser automation and quick JS evaluation while developing.

## Cycle Proxy

> **`vsxdt.toggleProxies`** · **DevTools: Cycle Proxy** · **`Alt+Shift+P`**
>
> Cycles VS Code global proxy settings: each entry in `vsxdt.proxyList`, then no proxy, then system proxy, then repeats—useful for rotating HTTP(S) proxies without opening Settings.

1. Open **Settings → vsxdt → Proxy List**, click **Add Item**: **Item** = proxy address, **Value** = hex color (e.g. `#4caf50`). Or run **DevTools: Manage Proxy List**.
2. Run **DevTools: Cycle Proxy** from the Command Palette, or press `Alt+Shift+P` if not bound elsewhere.
3. A permanent status-bar ring (SwitchyOmega-style) shows the active mode:
   - **Colored ring** — that proxy is in use (`http.proxy` set; color from the entry or a default)
   - **Gray ring** — no proxy (`http.proxySupport` off)
   - **Black ring** — system proxy (empty `http.proxy`, `http.proxySupport` override); included in the cycle only when **Include system proxy** is enabled

If `vsxdt.proxyList` is empty, the cycle command offers to open the manager. Click the status-bar item to cycle.

## Demo

[screendemo.webm](https://github.com/user-attachments/assets/583bd84c-01c3-48b4-9dde-5885c84eb058)

## Features

- **Cycle Proxy** (`vsxdt.toggleProxies`):
  - Rotates through `vsxdt.proxyList`, no proxy, and system proxy; permanent colored status-bar ring; see [Cycle Proxy](#cycle-proxy) above.
- **Manage Proxy List** (`vsxdt.manageProxies`):
  - Webview GUI to add/edit/remove/reorder proxies with a color picker (Settings UI cannot do this natively).
- **Eval Selection** (`vsxdt.evalSelection`):
  - Runs selected JavaScript from a `.code.js` editor using Node `vm`.
  - Appends the result directly after the selection as quoted output.
- **Input Inject Panel** (`vsxdt.showInputInjectDialog`):
  - Opens a webview form to send keystroke sequences to a Chrome page over CDP.
  - Targets editable elements matched by a CSS selector and prints verbose logs.

## Requirements

- Node.js 20+ recommended
- [pnpm](https://pnpm.io/)
- Google Chrome / Chromium started with remote debugging, e.g.:

```bash
google-chrome --remote-debugging-port=9222
```

## Extension settings

- `vsxdt.chromeHost` (default: `127.0.0.1`)
- `vsxdt.chromePort` (default: `9222`)
- `vsxdt.targetUrlIncludes` (default: empty)
- `vsxdt.maxResultLength` (default: `20000`)
- `vsxdt.proxyList` (default: `{}`): address → hex color map (Settings shows Item/Value + Add Item).
- `vsxdt.includeSystemProxy` (default: `false`): include system proxy in the cycle after no proxy.

## Development

Install dependencies:

```bash
pnpm install
```

Build:

```bash
pnpm run compile
```

Watch mode:

```bash
pnpm run watch
```

Package VSIX:

```bash
pnpm run package
```

## Usage

1. Optionally run **DevTools: Cycle Proxy** (`Alt+Shift+P`) to rotate `http.proxy` if you use `vsxdt.proxyList`—see [Cycle Proxy](#cycle-proxy).
2. Open a `.code.js` file.
3. Select JavaScript and press `F5` (or run **DevTools: Eval Selection**).
4. Run **DevTools: Show Input Inject Dialog** to open the panel.
5. Provide:
   - CSS selector
   - JSON array of keys, e.g. `["h","e","l","l","o","Enter"]`

## Debian packaging

Debian metadata is under `debian/`.

Build package:

```bash
dpkg-buildpackage -us -uc
```

## License

Copyright (C) 2026 Lenik <vsxdt@bodz.net>

Licensed under **AGPL-3.0-or-later**.  
See `LICENSE` for the full text and supplemental project terms.
