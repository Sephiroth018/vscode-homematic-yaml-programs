import {
  CHANNEL_METHODS,
  DEVICE_METHODS,
  listDatapointMethods,
  listGeneralDatapointMethods,
} from "@vscode-homematic-yaml-programs/core";
import { EventEmitter, l10n, ThemeIcon, TreeItem, TreeItemCollapsibleState } from "vscode";
import type { Channel, Datapoint, Device, ScriptMethod, ValueType } from "@vscode-homematic-yaml-programs/core";
import type { Disposable, Event, TreeDataProvider } from "vscode";
import type { InventoryLoader } from "./inventoryLoader";

/** What a group of nodes holds: an object's methods, the general ones of a datapoint, its channels or datapoints. */
type GroupName = "methods" | "general" | "channels" | "datapoints";

/** A node of the tree; a group's and a method's item ID is derived from its parent's, so that it's unique in the view. */
export type InventoryNode =
  | { readonly kind: "device"; readonly device: Device }
  | { readonly kind: "channel"; readonly channel: Channel }
  | { readonly kind: "datapoint"; readonly datapoint: Datapoint }
  | {
      readonly kind: "group";
      readonly id: string;
      readonly name: GroupName;
      readonly children: readonly InventoryNode[];
    }
  | { readonly kind: "method"; readonly id: string; readonly method: ScriptMethod; readonly description?: string };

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
      case "device": {
        const { id, channels } = node.device;
        return [
          methodGroup(id, "methods", DEVICE_METHODS),
          group(id, "channels", () => channels.map((channel) => ({ kind: "channel", channel }))),
        ];
      }
      case "channel": {
        const { id, datapoints } = node.channel;
        return [
          methodGroup(id, "methods", CHANNEL_METHODS),
          group(id, "datapoints", () => datapoints.map((datapoint) => ({ kind: "datapoint", datapoint }))),
        ];
      }
      case "datapoint":
        return [
          ...datapointMethodNodes(node.datapoint),
          methodGroup(node.datapoint.id, "general", listGeneralDatapointMethods(node.datapoint)),
        ];
      case "group":
        return [...node.children];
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
      case "group": {
        const item = groupItem(node.id, node.name);
        if (node.children.length === 0) {
          item.collapsibleState = TreeItemCollapsibleState.None;
        }
        return item;
      }
      case "method": {
        const item = labeledItem(node.id, formatSignature(node.method), TreeItemCollapsibleState.None, "symbol-method");
        if (node.description !== undefined) {
          item.description = node.description;
        }
        return item;
      }
    }
  }
}

function labeledItem(id: string, label: string, collapsibleState: TreeItemCollapsibleState, icon: string): TreeItem {
  const item = new TreeItem(label, collapsibleState);
  // VS Code keeps an item expanded across refreshes by its ID, which unlike its label stays when an object's renamed.
  item.id = id;
  item.iconPath = new ThemeIcon(icon);
  return item;
}

function objectItem(
  { id, name }: { readonly id: number; readonly name: string },
  collapsibleState: TreeItemCollapsibleState,
  icon: string,
): TreeItem {
  return labeledItem(String(id), name, collapsibleState, icon);
}

function groupItem(id: string, name: GroupName): TreeItem {
  switch (name) {
    case "methods":
      return labeledItem(id, l10n.t("Methods"), TreeItemCollapsibleState.Collapsed, "list-tree");
    case "general":
      return labeledItem(id, l10n.t("General"), TreeItemCollapsibleState.Collapsed, "list-tree");
    case "channels":
      return labeledItem(id, l10n.t("Channels"), TreeItemCollapsibleState.Expanded, "list-tree");
    case "datapoints":
      return labeledItem(id, l10n.t("Datapoints"), TreeItemCollapsibleState.Expanded, "list-tree");
  }
}

/** Returns the group of the object, whose children get the group's ID as their parent's. */
function group(objectId: number, name: GroupName, children: (groupId: string) => InventoryNode[]): InventoryNode {
  const id = `${String(objectId)}/${name}`;
  return { kind: "group", id, name, children: children(id) };
}

function methodGroup(objectId: number, name: GroupName, methods: readonly ScriptMethod[]): InventoryNode {
  return group(objectId, name, (groupId) => methods.map((method) => methodNode(groupId, method)));
}

function methodNode(parentId: string, method: ScriptMethod, description?: string): InventoryNode {
  return {
    kind: "method",
    id: `${parentId}/${formatSignature(method)}`,
    method,
    ...(description === undefined || description === "" ? {} : { description }),
  };
}

/** Returns the nodes of the methods that read or write the datapoint's value; the writing one describes the value. */
function datapointMethodNodes(datapoint: Datapoint): InventoryNode[] {
  const parentId = String(datapoint.id);
  const writtenValue = describeWrittenValue(datapoint);
  return listDatapointMethods(datapoint).map((method) =>
    methodNode(parentId, method, method.parameters.length === 0 ? undefined : writtenValue),
  );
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
      ? [describeValueType(valueType), ...describeRange(range)]
      : [describeValueList(valueList)]),
    ...(unit === undefined ? [] : [unit]),
    ...(sendsEvents ? [l10n.t("events")] : []),
  ].join(", ");
}

/** Returns the names of the datapoint's values, or its range, its unit and whether it's an action, as a list. */
function describeWrittenValue({ range, valueList, unit, isAction }: Datapoint): string {
  return [
    ...(valueList === undefined ? describeRange(range) : [describeValueList(valueList)]),
    ...(unit === undefined ? [] : [unit]),
    ...(isAction ? [l10n.t("action")] : []),
  ].join(", ");
}

function describeValueList(valueList: readonly string[]): string {
  return l10n.t("value list ({0})", valueList.join(", "));
}

function describeRange(range: Datapoint["range"]): string[] {
  return range === undefined ? [] : [l10n.t("{0} to {1}", range.minimum, range.maximum)];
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
