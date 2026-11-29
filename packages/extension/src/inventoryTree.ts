import { EventEmitter, l10n, ThemeIcon, TreeItem, TreeItemCollapsibleState, window } from "vscode";
import { describeFailure } from "./commands";
import type { Channel, Datapoint, Device, ValueType } from "@vscode-homematic-yaml-programs/core";
import type { Disposable, Event, TreeDataProvider } from "vscode";
import type { InventoryLoader } from "./inventoryLoader";

export type InventoryNode =
  | { readonly kind: "device"; readonly device: Device }
  | { readonly kind: "channel"; readonly channel: Channel }
  | { readonly kind: "datapoint"; readonly datapoint: Datapoint };

/** The inventory's devices, their channels and, fetched when a channel is expanded, its datapoints. */
export class InventoryTree implements TreeDataProvider<InventoryNode>, Disposable {
  readonly #inventory: Pick<InventoryLoader, "state" | "loadDatapoints">;
  readonly #changes = new EventEmitter<InventoryNode | undefined>();
  /** The channel nodes whose datapoints couldn't be fetched. */
  readonly #failedChannels = new WeakSet<InventoryNode>();

  constructor(inventory: Pick<InventoryLoader, "state" | "loadDatapoints">) {
    this.#inventory = inventory;
  }

  get onDidChangeTreeData(): Event<InventoryNode | undefined> {
    return this.#changes.event;
  }

  /** Shows the inventory anew, after its state changed. */
  refresh(): void {
    this.#changes.fire(undefined);
  }

  /**
   * Fetches an expanded channel's datapoints again if that failed before. VS Code keeps the empty children it got, so
   * expanding alone doesn't ask for them again.
   */
  retryFailedChannel(node: InventoryNode): void {
    if (this.#failedChannels.delete(node)) {
      this.#changes.fire(node);
    }
  }

  dispose(): void {
    this.#changes.dispose();
  }

  async getChildren(node?: InventoryNode): Promise<InventoryNode[]> {
    if (node === undefined) {
      const { state } = this.#inventory;
      return state.kind === "loaded" ? state.devices.map((device) => ({ kind: "device", device })) : [];
    }
    switch (node.kind) {
      case "device":
        return node.device.channels.map((channel) => ({ kind: "channel", channel }));
      case "channel":
        return this.#datapointNodes(node, node.channel);
      case "datapoint":
        return [];
    }
  }

  getTreeItem(node: InventoryNode): TreeItem {
    switch (node.kind) {
      case "device": {
        const item = treeItem(node.device, TreeItemCollapsibleState.Collapsed, "circuit-board");
        item.description = node.device.type;
        item.tooltip = `${node.device.address}\n${node.device.interfaceName}`;
        return item;
      }
      case "channel": {
        const item = treeItem(node.channel, TreeItemCollapsibleState.Collapsed, "symbol-interface");
        item.description = node.channel.type;
        item.tooltip = node.channel.address;
        return item;
      }
      case "datapoint": {
        const item = treeItem(node.datapoint, TreeItemCollapsibleState.None, "symbol-field");
        item.description = describeDatapoint(node.datapoint);
        return item;
      }
    }
  }

  async #datapointNodes(node: InventoryNode, channel: Channel): Promise<InventoryNode[]> {
    const result = await this.#inventory.loadDatapoints(channel.id);
    switch (result.kind) {
      case "fetched":
        return result.objects.map((datapoint) => ({ kind: "datapoint", datapoint }));
      case "discarded":
        return [];
      case "unreachable":
      case "certificateRejected":
      case "rpcError":
      case "invalidResponse":
        this.#failedChannels.add(node);
        void window.showErrorMessage(
          l10n.t("Loading the datapoints of {0} failed. {1}", channel.name, describeFailure(result)),
        );
        return [];
    }
  }
}

/** Returns the object's item, whose ID lets VS Code keep it expanded across a refresh. */
function treeItem(
  object: { readonly id: number; readonly name: string },
  collapsibleState: TreeItemCollapsibleState,
  icon: string,
): TreeItem {
  const item = new TreeItem(object.name, collapsibleState);
  item.id = String(object.id);
  item.iconPath = new ThemeIcon(icon);
  return item;
}

/** Returns the datapoint's value type and what it can do, as a list. */
function describeDatapoint({ valueType, canRead, canWrite, sendsEvents }: Datapoint): string {
  return [
    describeValueType(valueType),
    ...(canRead ? [l10n.t("read")] : []),
    ...(canWrite ? [l10n.t("write")] : []),
    ...(sendsEvents ? [l10n.t("events")] : []),
  ].join(", ");
}

function describeValueType(valueType: ValueType): string {
  switch (valueType) {
    case "boolean":
      return l10n.t("boolean");
    case "integer":
      return l10n.t("integer");
    case "float":
      return l10n.t("float");
    case "string":
      return l10n.t("string");
    case "other":
      return l10n.t("other type");
  }
}
