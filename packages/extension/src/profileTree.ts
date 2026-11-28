import { EventEmitter, ThemeIcon, TreeItem, TreeItemCollapsibleState } from "vscode";
import { readProfileSetting } from "./profileSetting";
import type { Event, TreeDataProvider } from "vscode";
import type { ConnectionState } from "./connection";
import type { Profile } from "./profiles";

const STATE_ICONS = {
  disconnected: "debug-disconnect",
  connecting: "sync~spin",
  connected: "plug",
} as const satisfies Record<ConnectionState["kind"], string>;

/** The profiles in the CCU profiles view, each marked with the connection's state where it's the connection's. */
export class ProfileTree implements TreeDataProvider<Profile> {
  readonly #connectionState: () => ConnectionState;
  readonly #changes = new EventEmitter<undefined>();

  constructor(connectionState: () => ConnectionState) {
    this.#connectionState = connectionState;
  }

  get onDidChangeTreeData(): Event<undefined> {
    return this.#changes.event;
  }

  /** Shows the profiles anew, after the setting or the connection changed. */
  refresh(): void {
    this.#changes.fire(undefined);
  }

  getChildren(profile?: Profile): Profile[] {
    return profile === undefined ? [...readProfileSetting().profiles] : [];
  }

  getTreeItem(profile: Profile): TreeItem {
    const state = this.#connectionState();
    const stateKind =
      state.kind !== "disconnected" && state.profile.name === profile.name ? state.kind : "disconnected";
    const item = new TreeItem(profile.name, TreeItemCollapsibleState.None);
    item.description = profile.url;
    item.tooltip = `${profile.username} on ${profile.url}`;
    item.iconPath = new ThemeIcon(STATE_ICONS[stateKind]);
    // The menus in the extension's manifest show each profile's actions by this value.
    item.contextValue = `${stateKind}Profile`;
    return item;
  }
}
