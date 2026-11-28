import { createJsonRpcClient, createNodeHttpTransport, systemScheduler } from "@vscode-homematic-yaml-programs/core";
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
import type { Profile } from "./profiles";

/** How long VS Code waits for extensions to deactivate before it ends the extension host (ExtHostExtensionService). */
export const DEACTIVATE_LIMIT_MS = 5_000;

interface Extension {
  readonly activate: (context: ExtensionContext) => void;
  readonly deactivate: () => Promise<void>;
}

/** Returns the extension's entry points, which share the connection that deactivating logs out. */
export function createExtension(): Extension {
  // Module-level state by exception: VS Code passes deactivate nothing that could reach the connection.
  let connection: Connection | undefined;
  return {
    activate(context) {
      const statusBarItem = window.createStatusBarItem(StatusBarAlignment.Left);
      const activeConnection = new Connection({
        createClient: (profile) => createJsonRpcClient(createNodeHttpTransport(profile)),
        scheduler: systemScheduler,
        onStateChange: (state) => {
          showConnectionState(statusBarItem, state);
        },
        onSessionLost: (profile, failure) => {
          void offerReconnect(commandContext, profile, failure);
        },
      });
      const commandContext: CommandContext = { connection: activeConnection, secrets: context.secrets };
      connection = activeConnection;
      showConnectionState(statusBarItem, activeConnection.state);
      statusBarItem.show();
      context.subscriptions.push(
        statusBarItem,
        commands.registerCommand(CONNECT_COMMAND, () => connectToCcu(commandContext)),
        commands.registerCommand(DISCONNECT_COMMAND, () => disconnectFromCcu(commandContext)),
        commands.registerCommand(FORGET_PASSWORD_COMMAND, () => forgetPassword(commandContext)),
      );
    },
    async deactivate() {
      if (connection === undefined) {
        return;
      }
      let limit: NodeJS.Timeout | undefined;
      await Promise.race([
        connection.disconnect(),
        new Promise((resolve) => {
          limit = setTimeout(resolve, DEACTIVATE_LIMIT_MS);
        }),
      ]);
      clearTimeout(limit);
    },
  };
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
