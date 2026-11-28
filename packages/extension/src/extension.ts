import { commands, StatusBarAlignment, window } from "vscode";
import {
  CONNECT_COMMAND,
  connectToCcu,
  connectToProfile,
  describeFailure,
  DISCONNECT_COMMAND,
  disconnectFromCcu,
  FORGET_PASSWORD_COMMAND,
  forgetPassword,
} from "./commands";
import { Connection } from "./connection";
import { showConnectionState } from "./statusBar";
import type { JsonRpcCallFailure } from "@vscode-homematic-yaml-programs/core";
import type { ExtensionContext } from "vscode";
import type { CommandContext } from "./commands";
import type { ConnectionDependencies } from "./connection";
import type { Profile } from "./profiles";

/** How long VS Code waits for extensions to deactivate before it ends the extension host (ExtHostExtensionService). */
export const DEACTIVATE_LIMIT_MS = 5_000;

/** The boundaries the extension's connection uses. */
type ExtensionDependencies = Pick<ConnectionDependencies, "createClient" | "scheduler">;

/** The extension, whose connection deactivating logs out. */
export class Extension {
  readonly #dependencies: ExtensionDependencies;
  #connection: Connection | undefined;

  constructor(dependencies: ExtensionDependencies) {
    this.#dependencies = dependencies;
  }

  activate(context: ExtensionContext): void {
    const statusBarItem = window.createStatusBarItem(StatusBarAlignment.Left);
    const connection = new Connection({
      ...this.#dependencies,
      onStateChange: (state) => {
        showConnectionState(statusBarItem, state);
      },
      onSessionLost: (profile, failure) => {
        void offerReconnect(commandContext, profile, failure);
      },
    });
    const commandContext: CommandContext = { connection, secrets: context.secrets };
    this.#connection = connection;
    showConnectionState(statusBarItem, connection.state);
    statusBarItem.show();
    context.subscriptions.push(
      statusBarItem,
      commands.registerCommand(CONNECT_COMMAND, () => connectToCcu(commandContext)),
      commands.registerCommand(DISCONNECT_COMMAND, () => disconnectFromCcu(commandContext)),
      commands.registerCommand(FORGET_PASSWORD_COMMAND, () => forgetPassword(commandContext)),
    );
  }

  async deactivate(): Promise<void> {
    if (this.#connection === undefined) {
      return;
    }
    let limit: NodeJS.Timeout | undefined;
    await Promise.race([
      this.#connection.disconnect(),
      new Promise((resolve) => {
        limit = setTimeout(resolve, DEACTIVATE_LIMIT_MS);
      }),
    ]);
    clearTimeout(limit);
  }
}

async function offerReconnect(context: CommandContext, profile: Profile, failure: JsonRpcCallFailure): Promise<void> {
  const choice = await window.showWarningMessage(
    `Lost the connection to ${profile.name}: ${describeFailure(failure)}.`,
    "Reconnect",
  );
  if (choice !== undefined) {
    await connectToProfile(context, profile);
  }
}
