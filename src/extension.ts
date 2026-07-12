import * as vscode from "vscode";
import { evalSelectionAndAppend } from "./evalSelection";
import { InputInjectPanel } from "./panel";
import { ProxyListPanel } from "./proxyListPanel";
import {
  ensureProxyListColors,
  migrateProxyListSetting,
  registerProxyStatusBar,
  toggleProxies,
} from "./toggleProxies";

export function activate(context: vscode.ExtensionContext) {
  const panel = new InputInjectPanel();
  const proxyListPanel = new ProxyListPanel();

  void migrateProxyListSetting()
    .then(() => ensureProxyListColors())
    .finally(() => {
      registerProxyStatusBar(context);
    });

  context.subscriptions.push(
    vscode.commands.registerCommand("vsxdt.toggleProxies", async () => {
      await toggleProxies(context);
    })
  );

  context.subscriptions.push(
    vscode.commands.registerCommand("vsxdt.manageProxies", () => {
      proxyListPanel.show(context);
    })
  );

  context.subscriptions.push(
    vscode.commands.registerCommand("vsxdt.evalSelection", async () => {
      await evalSelectionAndAppend();
    })
  );

  context.subscriptions.push(
    vscode.commands.registerCommand("vsxdt.showInputInjectDialog", () => {
      panel.show(context);
    })
  );
}

export function deactivate() {}
