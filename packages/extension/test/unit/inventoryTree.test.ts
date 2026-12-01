import { DATAPOINT_METHODS } from "@vscode-homematic-yaml-programs/core";
import { assert, describe, expect, test, vi } from "vitest";
import { InventoryLoader } from "../../src/inventoryLoader";
import { InventoryTree } from "../../src/inventoryTree";
import { DATAPOINT, loadingRunner } from "../support/inventoryFakes";
import { firstEventEmitter } from "../support/vscodeAnswers";
import type { Channel, Datapoint, ValueType } from "@vscode-homematic-yaml-programs/core";
import type { TreeItem } from "vscode";
import type { InventoryNode } from "../../src/inventoryTree";

vi.mock("vscode", () => import("../support/vscodeMock"));

const CHANNEL: Channel = { id: 12, name: "Test switch:1", address: "CUX2801001:1", type: "SWITCH", datapoints: [] };

/** Returns a tree of a loaded inventory. */
async function aTree(): Promise<InventoryTree> {
  const loader = new InventoryLoader(vi.fn());
  await loader.load(loadingRunner());
  return new InventoryTree(loader);
}

function anEmptyTree(): InventoryTree {
  return new InventoryTree(new InventoryLoader(vi.fn()));
}

/** Returns the child at the path of indexes, from the root down. */
function childAt(tree: InventoryTree, ...path: readonly number[]): InventoryNode {
  let node: InventoryNode | undefined;
  for (const index of path) {
    node = tree.getChildren(node)[index];
    assert(node !== undefined, `there is no child ${String(index)}`);
  }
  assert(node !== undefined, "the path is empty");
  return node;
}

function itemsOf(tree: InventoryTree, nodes: readonly InventoryNode[]): TreeItem[] {
  return nodes.map((node) => tree.getTreeItem(node));
}

/** Returns the items of the node and all its descendants. */
function allItems(tree: InventoryTree, node: InventoryNode): TreeItem[] {
  return [tree.getTreeItem(node), ...tree.getChildren(node).flatMap((child) => allItems(tree, child))];
}

function aDatapointNode(datapoint: Partial<Datapoint>): InventoryNode {
  return { kind: "datapoint", datapoint: { ...DATAPOINT, ...datapoint } };
}

function describedAs(datapoint: Partial<Datapoint>): unknown {
  return anEmptyTree().getTreeItem(aDatapointNode(datapoint)).description;
}

/** Returns the description of the datapoint's method that writes its value, its first if it can't be read. */
function writerDescribedAs(datapoint: Partial<Datapoint>): unknown {
  const tree = anEmptyTree();
  const [writer] = itemsOf(tree, tree.getChildren(aDatapointNode({ canRead: false, ...datapoint })));
  return writer?.description;
}

describe("InventoryTree", () => {
  test("without a loaded inventory it is empty", () => {
    expect(anEmptyTree().getChildren()).toStrictEqual([]);
  });

  test("a device's item shows its name and type, with address and interface as tooltip", async () => {
    const tree = await aTree();

    const item = tree.getTreeItem(childAt(tree, 0));

    expect(item).toMatchObject({
      id: "11",
      label: "Test switch",
      description: "HM-LC-Sw1",
      tooltip: "CUX2801001\nCUxD",
      iconPath: { id: "circuit-board" },
      collapsibleState: 1,
    });
  });

  test("a device's children are its methods, collapsed, and its channels, expanded", async () => {
    const tree = await aTree();

    const items = itemsOf(tree, tree.getChildren(childAt(tree, 0)));

    expect(items).toMatchObject([
      { id: "11/methods", label: "Methods", collapsibleState: 1 },
      { id: "11/channels", label: "Channels", collapsibleState: 2 },
    ]);
  });

  test("a device's methods are listed by their signatures", async () => {
    const tree = await aTree();

    const labels = itemsOf(tree, tree.getChildren(childAt(tree, 0, 0))).map(({ label }) => label);

    expect(labels).toContain("Channels(): object");
  });

  test("a channel's item shows its name and type, with the address as tooltip", async () => {
    const tree = await aTree();

    const item = tree.getTreeItem(childAt(tree, 0, 1, 0));

    expect(item).toMatchObject({
      id: "12",
      label: "Test switch:1",
      description: "SWITCH",
      tooltip: "CUX2801001:1",
      collapsibleState: 1,
    });
  });

  test("a channel's children are its methods, collapsed, and its datapoints, expanded", async () => {
    const tree = await aTree();

    const items = itemsOf(tree, tree.getChildren(childAt(tree, 0, 1, 0)));

    expect(items).toMatchObject([
      { id: "12/methods", label: "Methods", collapsibleState: 1 },
      { id: "12/datapoints", label: "Datapoints", collapsibleState: 2 },
    ]);
  });

  test("a channel's methods include those with a parameter, in their signatures", async () => {
    const tree = await aTree();

    const labels = itemsOf(tree, tree.getChildren(childAt(tree, 0, 1, 0, 0))).map(({ label }) => label);

    expect(labels).toContain("DPByHssDP(string name): object");
  });

  test("the datapoints group lists the channel's datapoints", async () => {
    const tree = await aTree();

    const children = tree.getChildren(childAt(tree, 0, 1, 0, 1));

    expect(children).toStrictEqual([{ kind: "datapoint", datapoint: DATAPOINT }]);
  });

  test("a channel without datapoints has a datapoints group that can't be expanded", () => {
    const tree = anEmptyTree();
    const [, datapoints] = tree.getChildren({ kind: "channel", channel: CHANNEL });
    assert(datapoints !== undefined, "the channel has no datapoints group");

    const item = tree.getTreeItem(datapoints);

    expect(item).toMatchObject({ id: "12/datapoints", collapsibleState: 0 });
  });

  test("a datapoint's item has its ID and name and can be expanded", () => {
    const item = anEmptyTree().getTreeItem(aDatapointNode({}));

    expect(item).toMatchObject({ id: "13", label: "STATE", collapsibleState: 1 });
  });

  test("a datapoint's children are its own methods and the general ones, collapsed", () => {
    const tree = anEmptyTree();

    const items = itemsOf(tree, tree.getChildren(aDatapointNode({})));

    expect(items).toMatchObject([
      { id: "13/Value(): boolean", label: "Value(): boolean", iconPath: { id: "symbol-method" }, collapsibleState: 0 },
      { id: "13/State(): boolean", label: "State(): boolean" },
      { id: "13/State(boolean value)", label: "State(boolean value)" },
      { id: "13/general", label: "General", collapsibleState: 1 },
    ]);
  });

  test("the general group lists the methods every datapoint has", () => {
    const tree = anEmptyTree();
    const generalNode = tree.getChildren(aDatapointNode({})).at(-1);
    assert(generalNode !== undefined, "the datapoint has no children");

    const items = itemsOf(tree, tree.getChildren(generalNode));

    expect([items.length, items[0]]).toMatchObject([
      DATAPOINT_METHODS.length,
      { id: "13/general/LastValue(): var", label: "LastValue(): var" },
    ]);
  });

  test("a method has no children", () => {
    const children = anEmptyTree().getChildren({
      kind: "method",
      id: "13/Value(): real",
      method: { name: "Value", parameters: [], returnType: "real" },
    });

    expect(children).toStrictEqual([]);
  });

  test("the items' IDs are unique across two datapoints of a channel", () => {
    const tree = anEmptyTree();
    const channel = { ...CHANNEL, datapoints: [DATAPOINT, { ...DATAPOINT, id: 14, name: "WORKING" }] };

    const ids = allItems(tree, { kind: "channel", channel }).map(({ id }) => id);

    expect(new Set(ids).size).toBe(ids.length);
  });

  test.each<{ datapoint: Partial<Datapoint>; description: string }>([
    { datapoint: {}, description: "boolean, events" },
    { datapoint: { sendsEvents: false }, description: "boolean" },
    {
      datapoint: { valueType: "float", range: { minimum: 0, maximum: 1 }, unit: "100%" },
      description: "float, 0 to 1, 100%, events",
    },
    {
      datapoint: { valueType: "integer", range: { minimum: -100, maximum: 100 } },
      description: "integer, -100 to 100, events",
    },
    {
      datapoint: { valueType: "integer", range: { minimum: 0, maximum: 2 }, valueList: ["NO_ERROR", "MOTOR_ERROR"] },
      description: "value list (NO_ERROR, MOTOR_ERROR), events",
    },
  ])("a datapoint's item is described as $description", ({ datapoint, description }) => {
    expect(describedAs(datapoint)).toBe(description);
  });

  test.each<{ valueType: ValueType; description: string }>([
    { valueType: "integer", description: "integer, events" },
    { valueType: "float", description: "float, events" },
    { valueType: "string", description: "string, events" },
    { valueType: "other", description: "other type, events" },
  ])("a datapoint of type $valueType is described as $description", ({ valueType, description }) => {
    expect(describedAs({ valueType })).toBe(description);
  });

  test.each<{ datapoint: Partial<Datapoint>; description: string | undefined }>([
    { datapoint: {}, description: undefined },
    { datapoint: { isAction: true }, description: "action" },
    {
      datapoint: { valueType: "integer", range: { minimum: 0, maximum: 100 }, unit: "s" },
      description: "0 to 100, s",
    },
    {
      datapoint: { valueType: "integer", range: { minimum: 0, maximum: 1 }, valueList: ["OFF", "ON"], isAction: true },
      description: "value list (OFF, ON), action",
    },
  ])("a datapoint's method that writes it is described as $description", ({ datapoint, description }) => {
    expect(writerDescribedAs(datapoint)).toBe(description);
  });

  test("a datapoint's methods that read it have no description", () => {
    const tree = anEmptyTree();

    const [value] = itemsOf(tree, tree.getChildren(aDatapointNode({ range: { minimum: 0, maximum: 1 } })));

    expect(value?.description).toBeUndefined();
  });

  test("refreshing fires the change event the tree offers", () => {
    const tree = anEmptyTree();

    tree.refresh();

    const { event, fire } = firstEventEmitter();
    expect([tree.onDidChangeTreeData, fire.mock.calls]).toStrictEqual([event, [[undefined]]]);
  });

  test("disposing disposes the change event", () => {
    anEmptyTree().dispose();

    expect(firstEventEmitter().dispose).toHaveBeenCalledOnce();
  });
});
