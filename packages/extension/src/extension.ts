import { commands, l10n, ProgressLocation, StatusBarAlignment, window, workspace } from "vscode";
import {
  ADD_PROFILE_COMMAND,
  CONNECT_COMMAND,
  DEVICES_VIEW,
  DISCONNECT_COMMAND,
  EDIT_PROFILE_COMMAND,
  EDIT_PROFILES_JSON_COMMAND,
  INVENTORY_STATE_CONTEXT,
  PROFILES_VIEW,
  REFRESH_INVENTORY_COMMAND,
  REMOVE_PASSWORD_COMMAND,
  REMOVE_PROFILE_COMMAND,
  SHOW_PROFILES_COMMAND,
} from "./commandIds";
import {
  connectToCcu,
  connectToProfile,
  describeFailure,
  disconnectFromCcu,
  isUnchangedSinceOffer,
  removePassword,
} from "./commands";
import { Connection } from "./connection";
import { InventoryLoader } from "./inventoryLoader";
import { InventoryTree } from "./inventoryTree";
import {
  addProfile,
  disconnectFromChangedProfile,
  editProfile,
  editProfilesJson,
  removeProfile,
  showProfiles,
} from "./profileCommands";
import { PROFILES_SETTING } from "./profileSetting";
import { ProfileTree } from "./profileTree";
import { showConnectionState } from "./statusBar";
import type { JsonRpcCallFailure } from "@vscode-homematic-yaml-programs/core";
import type { ExtensionContext } from "vscode";
import type { CommandContext } from "./commands";
import type { ConnectionDependencies } from "./connection";
import type { InventoryState } from "./inventoryLoader";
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
        profileTree.refresh();
        switch (state.kind) {
          case "connected":
            void loadInventory(connection, inventory);
            break;
          case "disconnected":
            inventory.clear();
            break;
          case "connecting":
            break;
        }
      },
      onSessionLost: (profile, failure) => {
        void offerReconnect(commandContext, profile, failure);
      },
    });
    const profileTree = new ProfileTree(() => connection.state);
    const inventory = new InventoryLoader((state) => {
      showInventoryState(state);
      inventoryTree.refresh();
    });
    const inventoryTree = new InventoryTree(inventory);
    // Unlike registerTreeDataProvider, createTreeView reports expanded items.
    const devicesView = window.createTreeView(DEVICES_VIEW, { treeDataProvider: inventoryTree });
    const commandContext: CommandContext = { connection, secrets: context.secrets };
    this.#connection = connection;
    showConnectionState(statusBarItem, connection.state);
    showInventoryState(inventory.state);
    statusBarItem.show();
    // The profiles view passes the profile of the item whose action runs a command; elsewhere it gets none.
    context.subscriptions.push(
      statusBarItem,
      profileTree,
      window.registerTreeDataProvider(PROFILES_VIEW, profileTree),
      inventoryTree,
      devicesView,
      devicesView.onDidExpandElement(({ element }) => {
        inventoryTree.retryFailedChannel(element);
      }),
      workspace.onDidChangeConfiguration((change) => {
        if (change.affectsConfiguration(PROFILES_SETTING)) {
          profileTree.refresh();
          void disconnectFromChangedProfile(commandContext);
        }
      }),
      commands.registerCommand(CONNECT_COMMAND, (profile?: Profile) => connectToCcu(commandContext, profile)),
      commands.registerCommand(DISCONNECT_COMMAND, () => disconnectFromCcu(commandContext)),
      commands.registerCommand(REMOVE_PASSWORD_COMMAND, (profile?: Profile) => removePassword(commandContext, profile)),
      commands.registerCommand(ADD_PROFILE_COMMAND, () => addProfile(commandContext)),
      commands.registerCommand(EDIT_PROFILE_COMMAND, (profile?: Profile) => editProfile(commandContext, profile)),
      commands.registerCommand(REMOVE_PROFILE_COMMAND, (profile?: Profile) => removeProfile(commandContext, profile)),
      commands.registerCommand(SHOW_PROFILES_COMMAND, showProfiles),
      commands.registerCommand(EDIT_PROFILES_JSON_COMMAND, editProfilesJson),
      commands.registerCommand(REFRESH_INVENTORY_COMMAND, () => loadInventory(connection, inventory)),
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

function showInventoryState(state: InventoryState): void {
  void commands.executeCommand("setContext", INVENTORY_STATE_CONTEXT, state.kind);
}

/** Loads the inventory of the connected CCU, if connected, and offers to try again when that fails. */
async function loadInventory(connection: Connection, inventory: InventoryLoader): Promise<void> {
  const { state } = connection;
  if (state.kind !== "connected") {
    return;
  }
  const result = await window.withProgress(
    { location: ProgressLocation.Window, title: l10n.t("Loading inventory") },
    () => inventory.load(state.session),
  );
  switch (result.kind) {
    case "fetched":
    case "discarded":
      return;
    case "unreachable":
    case "certificateRejected":
    case "rpcError":
    case "invalidResponse": {
      const choice = await window.showErrorMessage(
        l10n.t("Loading the inventory of {0} failed. {1}", state.profile.name, describeFailure(result)),
        l10n.t("Retry"),
      );
      if (choice !== undefined) {
        await loadInventory(connection, inventory);
      }
    }
  }
}

async function offerReconnect(context: CommandContext, profile: Profile, failure: JsonRpcCallFailure): Promise<void> {
  const choice = await window.showWarningMessage(
    l10n.t("Connection to {0} lost. {1}", profile.name, describeFailure(failure)),
    l10n.t("Reconnect"),
  );
  if (choice !== undefined && isUnchangedSinceOffer(profile)) {
    await connectToProfile(context, profile);
  }
}
