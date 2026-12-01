import { EventEmitter, l10n, ThemeIcon, TreeItem, TreeItemCollapsibleState } from "vscode";
import type { Channel, Datapoint, Device, ValueType } from "@vscode-homematic-yaml-programs/core";
import type { Disposable, Event, TreeDataProvider } from "vscode";
import type { InventoryLoader } from "./inventoryLoader";

export type InventoryNode =
  | { readonly kind: "device"; readonly device: Device }
  | { readonly kind: "channel"; readonly channel: Channel }
  | { readonly kind: "datapoint"; readonly datapoint: Datapoint };

/** The inventory's devices, their channels and their datapoints. */
export class InventoryTree implements TreeDataProvider<InventoryNode>, Disposable {
  readonly #inventory: InventoryLoader;
  readonly #changes = new EventEmitter<undefined>();

  constructor(inventory: InventoryLoader) {
    this.#inventory = inventory;
  }

  get onDidChangeTreeData(): Event<undefined> {
    return this.#changes.event;
  }

  /** Shows the inventory anew, after its state changed. */
  refresh(): void {
    this.#changes.fire(undefined);
  }

  dispose(): void {
    this.#changes.dispose();
  }

  getChildren(node?: InventoryNode): InventoryNode[] {
    if (node === undefined) {
      return this.#inventory.devices.map((device) => ({ kind: "device", device }));
    }
    switch (node.kind) {
      case "device":
        return node.device.channels.map((channel) => ({ kind: "channel", channel }));
      case "channel":
        return node.channel.datapoints.map((datapoint) => ({ kind: "datapoint", datapoint }));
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
}

function treeItem(
  { id, name }: { readonly id: number; readonly name: string },
  collapsibleState: TreeItemCollapsibleState,
  icon: string,
): TreeItem {
  const item = new TreeItem(name, collapsibleState);
  // VS Code keeps an item expanded across refreshes by its ID, which unlike its name stays when it's renamed.
  item.id = String(id);
  item.iconPath = new ThemeIcon(icon);
  return item;
}

/** Returns the datapoint's value type, range and unit and whether it sends events, as a list. */
function describeDatapoint({ valueType, range, unit, sendsEvents }: Datapoint): string {
  return [
    describeValueType(valueType),
    ...(range === undefined ? [] : [l10n.t("{0} to {1}", range.minimum, range.maximum)]),
    ...(unit === undefined ? [] : [unit]),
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
