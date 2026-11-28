import { HttpJsonRpcClient, NodeHttpTransport, SystemScheduler } from "@vscode-homematic-yaml-programs/core";
import { Extension } from "./extension";
import type { ExtensionContext } from "vscode";

// Module-level state by exception: VS Code passes deactivate nothing that could reach the connection.
const extension = new Extension({
  createClient: (profile) => new HttpJsonRpcClient(new NodeHttpTransport(profile)),
  scheduler: new SystemScheduler(),
});

// VS Code calls these two by name.
export function activate(context: ExtensionContext): void {
  extension.activate(context);
}

export async function deactivate(): Promise<void> {
  await extension.deactivate();
}
