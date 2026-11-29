import { commands, l10n, StatusBarAlignment, window, workspace } from "vscode";
import {
  ADD_PROFILE_COMMAND,
  CONNECT_COMMAND,
  DISCONNECT_COMMAND,
  EDIT_PROFILE_COMMAND,
  EDIT_PROFILES_JSON_COMMAND,
  FORGET_PASSWORD_COMMAND,
  PROFILES_VIEW,
  REMOVE_PROFILE_COMMAND,
  SHOW_PROFILES_COMMAND,
} from "./commandIds";
import {
  connectToCcu,
  connectToProfile,
  describeFailure,
  disconnectFromCcu,
  forgetPassword,
  isUnchangedSinceOffer,
} from "./commands";
import { Connection } from "./connection";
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
      },
      onSessionLost: (profile, failure) => {
        void offerReconnect(commandContext, profile, failure);
      },
    });
    const profileTree = new ProfileTree(() => connection.state);
    const commandContext: CommandContext = { connection, secrets: context.secrets };
    this.#connection = connection;
    showConnectionState(statusBarItem, connection.state);
    statusBarItem.show();
    // The profiles view passes the profile of the item whose action runs a command; elsewhere it gets none.
    context.subscriptions.push(
      statusBarItem,
      profileTree,
      window.registerTreeDataProvider(PROFILES_VIEW, profileTree),
      workspace.onDidChangeConfiguration((change) => {
        if (change.affectsConfiguration(PROFILES_SETTING)) {
          profileTree.refresh();
          void disconnectFromChangedProfile(commandContext);
        }
      }),
      commands.registerCommand(CONNECT_COMMAND, (profile?: Profile) => connectToCcu(commandContext, profile)),
      commands.registerCommand(DISCONNECT_COMMAND, () => disconnectFromCcu(commandContext)),
      commands.registerCommand(FORGET_PASSWORD_COMMAND, (profile?: Profile) => forgetPassword(commandContext, profile)),
      commands.registerCommand(ADD_PROFILE_COMMAND, () => addProfile(commandContext)),
      commands.registerCommand(EDIT_PROFILE_COMMAND, (profile?: Profile) => editProfile(commandContext, profile)),
      commands.registerCommand(REMOVE_PROFILE_COMMAND, (profile?: Profile) => removeProfile(commandContext, profile)),
      commands.registerCommand(SHOW_PROFILES_COMMAND, showProfiles),
      commands.registerCommand(EDIT_PROFILES_JSON_COMMAND, editProfilesJson),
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
    l10n.t("Lost the connection to {0}. {1}", profile.name, describeFailure(failure)),
    l10n.t("Reconnect"),
  );
  if (choice !== undefined && isUnchangedSinceOffer(profile)) {
    await connectToProfile(context, profile);
  }
}
