import { EventEmitter, l10n, ThemeIcon, TreeItem, TreeItemCollapsibleState } from "vscode";
import { profileConnectionState } from "./connection";
import { readProfileSetting } from "./profileSetting";
import type { Disposable, Event, TreeDataProvider } from "vscode";
import type { ConnectionState } from "./connection";
import type { Profile } from "./profiles";

const STATE_ICONS = {
  disconnected: "debug-disconnect",
  connecting: "sync~spin",
  connected: "plug",
} as const satisfies Record<ConnectionState["kind"], string>;

/** The profiles in the CCU profiles view, each marked with the connection's state where it's the connection's. */
export class ProfileTree implements TreeDataProvider<Profile>, Disposable {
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

  dispose(): void {
    this.#changes.dispose();
  }

  getChildren(profile?: Profile): Profile[] {
    return profile === undefined ? [...readProfileSetting().profiles] : [];
  }

  getTreeItem(profile: Profile): TreeItem {
    const stateKind = profileConnectionState(this.#connectionState(), profile);
    const item = new TreeItem(profile.name, TreeItemCollapsibleState.None);
    item.description = profile.url;
    item.tooltip = l10n.t("{0} on {1}", profile.username, profile.url);
    item.iconPath = new ThemeIcon(STATE_ICONS[stateKind]);
    // The menus in the extension's manifest show each profile's actions by this value.
    item.contextValue = `${stateKind}Profile`;
    return item;
  }
}
