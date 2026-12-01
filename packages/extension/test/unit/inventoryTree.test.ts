import { assert, describe, expect, test, vi } from "vitest";
import { InventoryLoader } from "../../src/inventoryLoader";
import { InventoryTree } from "../../src/inventoryTree";
import {
  DATAPOINT,
  DATAPOINT_ANSWER,
  DEVICE_ANSWER,
  DEVICE_ID_ANSWER,
  runnerAnswering,
} from "../support/inventoryFakes";
import { firstEventEmitter } from "../support/vscodeAnswers";
import type { Datapoint, ValueType } from "@vscode-homematic-yaml-programs/core";
import type { InventoryNode } from "../../src/inventoryTree";

vi.mock("vscode", () => import("../support/vscodeMock"));

/** Returns a tree of a loaded inventory. */
async function aTree(): Promise<InventoryTree> {
  const loader = new InventoryLoader(vi.fn());
  await loader.load(runnerAnswering(DEVICE_ID_ANSWER, DEVICE_ANSWER, DATAPOINT_ANSWER));
  return new InventoryTree(loader);
}

function firstChild(tree: InventoryTree, node?: InventoryNode): InventoryNode {
  const [child] = tree.getChildren(node);
  assert(child !== undefined, "there is no child");
  return child;
}

function describedAs(datapoint: Partial<Datapoint>): unknown {
  const tree = new InventoryTree(new InventoryLoader(vi.fn()));
  return tree.getTreeItem({ kind: "datapoint", datapoint: { ...DATAPOINT, ...datapoint } }).description;
}

describe("InventoryTree", () => {
  test("without a loaded inventory it is empty", () => {
    expect(new InventoryTree(new InventoryLoader(vi.fn())).getChildren()).toStrictEqual([]);
  });

  test("a device's item shows its name and type, with address and interface as tooltip", async () => {
    const tree = await aTree();

    const item = tree.getTreeItem(firstChild(tree));

    expect(item).toMatchObject({
      id: "11",
      label: "Test switch",
      description: "HM-LC-Sw1",
      tooltip: "CUX2801001\nCUxD",
      iconPath: { id: "circuit-board" },
      collapsibleState: 1,
    });
  });

  test("a channel's item shows its name and type, with the address as tooltip", async () => {
    const tree = await aTree();

    const item = tree.getTreeItem(firstChild(tree, firstChild(tree)));

    expect(item).toMatchObject({
      id: "12",
      label: "Test switch:1",
      description: "SWITCH",
      tooltip: "CUX2801001:1",
      collapsibleState: 1,
    });
  });

  test("a channel's children are its datapoints", async () => {
    const tree = await aTree();

    const children = tree.getChildren(firstChild(tree, firstChild(tree)));

    expect(children).toStrictEqual([{ kind: "datapoint", datapoint: DATAPOINT }]);
  });

  test("a datapoint has no children", () => {
    const tree = new InventoryTree(new InventoryLoader(vi.fn()));

    expect(tree.getChildren({ kind: "datapoint", datapoint: DATAPOINT })).toStrictEqual([]);
  });

  test("a datapoint's item has its ID and name and can't be expanded", () => {
    const tree = new InventoryTree(new InventoryLoader(vi.fn()));

    const item = tree.getTreeItem({ kind: "datapoint", datapoint: DATAPOINT });

    expect(item).toMatchObject({ id: "13", label: "STATE", collapsibleState: 0 });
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
    { datapoint: { valueType: "string", sendsEvents: false }, description: "string" },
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

  test("refreshing fires the change event the tree offers", () => {
    const tree = new InventoryTree(new InventoryLoader(vi.fn()));

    tree.refresh();

    const { event, fire } = firstEventEmitter();
    expect([tree.onDidChangeTreeData, fire.mock.calls]).toStrictEqual([event, [[undefined]]]);
  });

  test("disposing disposes the change event", () => {
    new InventoryTree(new InventoryLoader(vi.fn())).dispose();

    expect(firstEventEmitter().dispose).toHaveBeenCalledOnce();
  });
});
