import { l10n } from "vscode";
import { CONNECT_COMMAND, DISCONNECT_COMMAND } from "./commandIds";
import type { StatusBarItem } from "vscode";
import type { ConnectionState } from "./connection";

/** Shows the connection's state in the status bar item, which connects or disconnects when clicked. */
export function showConnectionState(
  item: Pick<StatusBarItem, "text" | "tooltip" | "command">,
  state: ConnectionState,
): void {
  switch (state.kind) {
    case "disconnected":
      item.text = "$(debug-disconnect) CCU";
      item.tooltip = l10n.t("Not connected to a CCU. Click to connect.");
      item.command = CONNECT_COMMAND;
      return;
    case "connecting":
      item.text = `$(sync~spin) ${state.profile.name}`;
      item.tooltip = l10n.t("Connecting to {0}…", state.profile.url);
      item.command = undefined;
      return;
    case "connected":
      item.text = `$(plug) ${state.profile.name}`;
      item.tooltip = l10n.t("Connected to {0} as {1}. Click to disconnect.", state.profile.url, state.profile.username);
      item.command = DISCONNECT_COMMAND;
  }
}
