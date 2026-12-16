import {
  CHANNEL_METHODS,
  DEVICE_METHODS,
  listDatapointMethods,
  listGeneralDatapointMethods,
  toScriptType,
} from "@vscode-homematic-yaml-programs/core";
import { EventEmitter, l10n, ThemeIcon, TreeItem, TreeItemCollapsibleState } from "vscode";
import type { Channel, Datapoint, Device, ScriptMethod } from "@vscode-homematic-yaml-programs/core";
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
          createMethodGroup(id, "methods", DEVICE_METHODS),
          createGroup(id, "channels", () => channels.map((channel) => ({ kind: "channel", channel }))),
        ];
      }
      case "channel": {
        const { id, datapoints } = node.channel;
        return [
          createMethodGroup(id, "methods", CHANNEL_METHODS),
          createGroup(id, "datapoints", () => datapoints.map((datapoint) => ({ kind: "datapoint", datapoint }))),
        ];
      }
      case "datapoint":
        return [
          ...createDatapointMethodNodes(node.datapoint),
          createMethodGroup(node.datapoint.id, "general", listGeneralDatapointMethods(node.datapoint)),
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
        const item = createObjectItem(node.device, TreeItemCollapsibleState.Collapsed, "circuit-board");
        item.description = node.device.type;
        item.tooltip = `${node.device.address}\n${node.device.interfaceName}`;
        return item;
      }
      case "channel": {
        const item = createObjectItem(node.channel, TreeItemCollapsibleState.Collapsed, "symbol-interface");
        item.description = node.channel.type;
        item.tooltip = node.channel.address;
        return item;
      }
      case "datapoint": {
        const item = createObjectItem(node.datapoint, TreeItemCollapsibleState.Collapsed, "symbol-field");
        item.description = describeDatapoint(node.datapoint);
        return item;
      }
      case "group": {
        const item = createGroupItem(node.id, node.name);
        if (node.children.length === 0) {
          item.collapsibleState = TreeItemCollapsibleState.None;
        }
        return item;
      }
      case "method": {
        const item = createLabeledItem(
          node.id,
          formatSignature(node.method),
          TreeItemCollapsibleState.None,
          "symbol-method",
        );
        if (node.description !== undefined) {
          item.description = node.description;
        }
        return item;
      }
    }
  }
}

function createLabeledItem(
  id: string,
  label: string,
  collapsibleState: TreeItemCollapsibleState,
  icon: string,
): TreeItem {
  const item = new TreeItem(label, collapsibleState);
  // VS Code keeps an item expanded across refreshes by its ID, which unlike its label stays when an object's renamed.
  item.id = id;
  item.iconPath = new ThemeIcon(icon);
  return item;
}

function createObjectItem(
  { id, name }: { readonly id: number; readonly name: string },
  collapsibleState: TreeItemCollapsibleState,
  icon: string,
): TreeItem {
  return createLabeledItem(String(id), name, collapsibleState, icon);
}

function createGroupItem(id: string, name: GroupName): TreeItem {
  switch (name) {
    case "methods":
      return createLabeledItem(id, l10n.t("Methods"), TreeItemCollapsibleState.Collapsed, "list-tree");
    case "general":
      return createLabeledItem(id, l10n.t("General"), TreeItemCollapsibleState.Collapsed, "list-tree");
    case "channels":
      return createLabeledItem(id, l10n.t("Channels"), TreeItemCollapsibleState.Expanded, "list-tree");
    case "datapoints":
      return createLabeledItem(id, l10n.t("Datapoints"), TreeItemCollapsibleState.Expanded, "list-tree");
  }
}

/** Returns the group of the object, whose children get the group's ID as their parent's. */
function createGroup(objectId: number, name: GroupName, children: (groupId: string) => InventoryNode[]): InventoryNode {
  const id = `${String(objectId)}/${name}`;
  return { kind: "group", id, name, children: children(id) };
}

function createMethodGroup(objectId: number, name: GroupName, methods: readonly ScriptMethod[]): InventoryNode {
  return createGroup(objectId, name, (groupId) => methods.map((method) => createMethodNode(groupId, method)));
}

function createMethodNode(parentId: string, method: ScriptMethod, description?: string): InventoryNode {
  return {
    kind: "method",
    id: `${parentId}/${formatSignature(method)}`,
    method,
    ...(description === undefined || description === "" ? {} : { description }),
  };
}

/** Returns the nodes of the methods that read or write the datapoint's value; the writing one describes the value. */
function createDatapointMethodNodes(datapoint: Datapoint): InventoryNode[] {
  const parentId = String(datapoint.id);
  const writtenValue = describeWrittenValue(datapoint);
  return listDatapointMethods(datapoint).map((method) =>
    createMethodNode(parentId, method, method.parameters.length === 0 ? undefined : writtenValue),
  );
}

/** Returns the method's signature in HM Script's types, such as `State(real value)` or `Value(): real`. */
function formatSignature({ name, parameters, returnType }: ScriptMethod): string {
  const parameterList = parameters.map((parameter) => `${parameter.type} ${parameter.name}`).join(", ");
  return `${name}(${parameterList})${returnType === undefined ? "" : `: ${returnType}`}`;
}

/**
 * Returns the datapoint's value type, in HM Script's types as its methods, or its value list, its range and unit and
 * whether it sends events, as a list.
 */
function describeDatapoint({ valueType, range, valueList, unit, sendsEvents }: Datapoint): string {
  return [
    ...(valueList === undefined ? [toScriptType(valueType), ...describeRange(range)] : [describeValueList(valueList)]),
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
