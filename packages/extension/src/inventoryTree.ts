import {
  CHANNEL_METHODS,
  DATAPOINT_METHODS,
  DEVICE_METHODS,
  listDatapointMethods,
} from "@vscode-homematic-yaml-programs/core";
import { EventEmitter, l10n, ThemeIcon, TreeItem, TreeItemCollapsibleState } from "vscode";
import type { Channel, Datapoint, Device, ScriptMethod, ValueType } from "@vscode-homematic-yaml-programs/core";
import type { Disposable, Event, TreeDataProvider } from "vscode";
import type { InventoryLoader } from "./inventoryLoader";

/** A node of the tree; a group's or a method's `parentId` is its parent's item ID, from which its own is derived. */
export type InventoryNode =
  | { readonly kind: "device"; readonly device: Device }
  | { readonly kind: "channel"; readonly channel: Channel }
  | { readonly kind: "datapoint"; readonly datapoint: Datapoint }
  | { readonly kind: "channels"; readonly device: Device }
  | { readonly kind: "datapoints"; readonly channel: Channel }
  | { readonly kind: "methods"; readonly parentId: string; readonly methods: readonly ScriptMethod[] }
  | { readonly kind: "generalMethods"; readonly datapoint: Datapoint }
  | {
      readonly kind: "method";
      readonly parentId: string;
      readonly method: ScriptMethod;
      readonly description?: string;
    };

/** The inventory's devices, their channels and their datapoints, with the methods HM Script offers on each. */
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
        return [
          { kind: "methods", parentId: String(node.device.id), methods: DEVICE_METHODS },
          { kind: "channels", device: node.device },
        ];
      case "channel":
        return [
          { kind: "methods", parentId: String(node.channel.id), methods: CHANNEL_METHODS },
          { kind: "datapoints", channel: node.channel },
        ];
      case "datapoint":
        return [...datapointMethodNodes(node.datapoint), { kind: "generalMethods", datapoint: node.datapoint }];
      case "channels":
        return node.device.channels.map((channel) => ({ kind: "channel", channel }));
      case "datapoints":
        return node.channel.datapoints.map((datapoint) => ({ kind: "datapoint", datapoint }));
      case "methods":
        return methodNodes(groupId(node), node.methods);
      case "generalMethods":
        return methodNodes(groupId(node), DATAPOINT_METHODS);
      case "method":
        return [];
    }
  }

  getTreeItem(node: InventoryNode): TreeItem {
    switch (node.kind) {
      case "device": {
        const item = objectItem(node.device, TreeItemCollapsibleState.Collapsed, "circuit-board");
        item.description = node.device.type;
        item.tooltip = `${node.device.address}\n${node.device.interfaceName}`;
        return item;
      }
      case "channel": {
        const item = objectItem(node.channel, TreeItemCollapsibleState.Collapsed, "symbol-interface");
        item.description = node.channel.type;
        item.tooltip = node.channel.address;
        return item;
      }
      case "datapoint": {
        const item = objectItem(node.datapoint, TreeItemCollapsibleState.Collapsed, "symbol-field");
        item.description = describeDatapoint(node.datapoint);
        return item;
      }
      case "channels":
        return groupItem(groupId(node), l10n.t("Channels"), TreeItemCollapsibleState.Expanded);
      case "datapoints":
        return groupItem(groupId(node), l10n.t("Datapoints"), TreeItemCollapsibleState.Expanded);
      case "methods":
        return groupItem(groupId(node), l10n.t("Methods"), TreeItemCollapsibleState.Collapsed);
      case "generalMethods":
        return groupItem(groupId(node), l10n.t("General"), TreeItemCollapsibleState.Collapsed);
      case "method": {
        const signature = formatSignature(node.method);
        const item = new TreeItem(signature, TreeItemCollapsibleState.None);
        item.id = `${node.parentId}/${signature}`;
        item.iconPath = new ThemeIcon("symbol-method");
        if (node.description !== undefined) {
          item.description = node.description;
        }
        return item;
      }
    }
  }
}

function objectItem(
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

function groupItem(id: string, label: string, collapsibleState: TreeItemCollapsibleState): TreeItem {
  const item = new TreeItem(label, collapsibleState);
  item.id = id;
  item.iconPath = new ThemeIcon("list-tree");
  return item;
}

/** Returns a group's item ID, which is unique in the view as its parent's is. */
function groupId(
  node: Extract<InventoryNode, { kind: "channels" | "datapoints" | "methods" | "generalMethods" }>,
): string {
  switch (node.kind) {
    case "channels":
      return `${String(node.device.id)}/channels`;
    case "datapoints":
      return `${String(node.channel.id)}/datapoints`;
    case "methods":
      return `${node.parentId}/methods`;
    case "generalMethods":
      return `${String(node.datapoint.id)}/general`;
  }
}

function methodNodes(parentId: string, methods: readonly ScriptMethod[]): InventoryNode[] {
  return methods.map((method) => ({ kind: "method", parentId, method }));
}

/** Returns the nodes of the methods that read or write the datapoint's value; the writing one describes the value. */
function datapointMethodNodes(datapoint: Datapoint): InventoryNode[] {
  const writtenValue = describeWrittenValue(datapoint);
  return listDatapointMethods(datapoint).map((method) => ({
    kind: "method",
    parentId: String(datapoint.id),
    method,
    ...(method.parameters.length === 0 || writtenValue === "" ? {} : { description: writtenValue }),
  }));
}

/** Returns the method's signature in HM Script's types, such as `State(real value)` or `Value(): real`. */
function formatSignature({ name, parameters, returnType }: ScriptMethod): string {
  const parameterList = parameters.map((parameter) => `${parameter.type} ${parameter.name}`).join(", ");
  return `${name}(${parameterList})${returnType === undefined ? "" : `: ${returnType}`}`;
}

/** Returns the datapoint's value type or value list, its range and unit and whether it sends events, as a list. */
function describeDatapoint({ valueType, range, valueList, unit, sendsEvents }: Datapoint): string {
  return [
    ...(valueList === undefined
      ? [describeValueType(valueType), ...(range === undefined ? [] : [describeRange(range)])]
      : [l10n.t("value list ({0})", valueList.join(", "))]),
    ...(unit === undefined ? [] : [unit]),
    ...(sendsEvents ? [l10n.t("events")] : []),
  ].join(", ");
}

/** Returns the names of the datapoint's values, or its range, its unit and whether it's an action, as a list. */
function describeWrittenValue({ range, valueList, unit, isAction }: Datapoint): string {
  return [
    ...(valueList === undefined ? (range === undefined ? [] : [describeRange(range)]) : [valueList.join(", ")]),
    ...(unit === undefined ? [] : [unit]),
    ...(isAction ? [l10n.t("action")] : []),
  ].join(", ");
}

function describeRange({ minimum, maximum }: NonNullable<Datapoint["range"]>): string {
  return l10n.t("{0} to {1}", minimum, maximum);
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
