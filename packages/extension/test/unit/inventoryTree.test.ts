import { assert, describe, expect, test, vi } from "vitest";
import { InventoryLoader } from "../../src/inventoryLoader";
import { InventoryTree } from "../../src/inventoryTree";
import {
  DATAPOINT,
  DATAPOINT_ANSWER,
  DEVICE_ANSWER,
  DEVICE_ID_ANSWER,
  runnerAnswering,
  UNREACHABLE,
} from "../support/inventoryFakes";
import { firstEventEmitter } from "../support/vscodeAnswers";
import { window } from "../support/vscodeMock";
import type { Datapoint, ScriptResult, ValueType } from "@vscode-homematic-yaml-programs/core";
import type { InventoryNode } from "../../src/inventoryTree";

vi.mock("vscode", () => import("../support/vscodeMock"));

/** Returns a tree of a loaded inventory, whose datapoint scripts get the answers in turn. */
async function aTree(...answers: readonly ScriptResult[]): Promise<InventoryTree> {
  const loader = new InventoryLoader(vi.fn());
  await loader.load(runnerAnswering(DEVICE_ID_ANSWER, DEVICE_ANSWER, ...answers));
  return new InventoryTree(loader);
}

async function firstChild(tree: InventoryTree, node?: InventoryNode): Promise<InventoryNode> {
  const [child] = await tree.getChildren(node);
  assert(child !== undefined, "there is no child");
  return child;
}

async function aChannelNode(tree: InventoryTree): Promise<InventoryNode> {
  return firstChild(tree, await firstChild(tree));
}

describe("InventoryTree", () => {
  test("without a loaded inventory it is empty", async () => {
    expect(await new InventoryTree(new InventoryLoader(vi.fn())).getChildren()).toStrictEqual([]);
  });

  test("a device's item shows its name and type, with address and interface as tooltip", async () => {
    const tree = await aTree();

    const item = tree.getTreeItem(await firstChild(tree));

    expect(item).toMatchObject({
      label: "Test switch",
      id: "11",
      description: "HM-LC-Sw1",
      tooltip: "CUX2801001\nCUxD",
      iconPath: { id: "circuit-board" },
      collapsibleState: 1,
    });
  });

  test("a channel's item shows its name and type, with the address as tooltip", async () => {
    const tree = await aTree();

    const item = tree.getTreeItem(await aChannelNode(tree));

    expect(item).toMatchObject({
      label: "Test switch:1",
      description: "SWITCH",
      tooltip: "CUX2801001:1",
      collapsibleState: 1,
    });
  });

  test("a channel's children are its datapoints, fetched when asked for", async () => {
    const tree = await aTree(DATAPOINT_ANSWER);

    const children = await tree.getChildren(await aChannelNode(tree));

    expect(children).toStrictEqual([{ kind: "datapoint", datapoint: DATAPOINT }]);
  });

  test("a datapoint has no children", async () => {
    const tree = await aTree();

    expect(await tree.getChildren({ kind: "datapoint", datapoint: DATAPOINT })).toStrictEqual([]);
  });

  test.each<{ datapoint: Partial<Datapoint>; description: string }>([
    { datapoint: {}, description: "boolean, read, write, events" },
    { datapoint: { canRead: false, sendsEvents: false }, description: "boolean, write" },
    { datapoint: { canRead: false, canWrite: false, sendsEvents: false }, description: "boolean" },
  ])("a datapoint's item is described as $description", ({ datapoint, description }) => {
    const tree = new InventoryTree(new InventoryLoader(vi.fn()));

    const item = tree.getTreeItem({ kind: "datapoint", datapoint: { ...DATAPOINT, ...datapoint } });

    expect(item).toMatchObject({ label: "STATE", description, collapsibleState: 0 });
  });

  test.each<{ valueType: ValueType; description: string }>([
    { valueType: "integer", description: "integer, read, write, events" },
    { valueType: "float", description: "float, read, write, events" },
    { valueType: "string", description: "string, read, write, events" },
    { valueType: "other", description: "other type, read, write, events" },
  ])("a datapoint of type $valueType is described as $description", ({ valueType, description }) => {
    const tree = new InventoryTree(new InventoryLoader(vi.fn()));

    const item = tree.getTreeItem({ kind: "datapoint", datapoint: { ...DATAPOINT, valueType } });

    expect(item).toMatchObject({ description });
  });

  test("a failed datapoint fetch shows an error and no children", async () => {
    const tree = await aTree(UNREACHABLE);

    const children = await tree.getChildren(await aChannelNode(tree));

    expect(children).toStrictEqual([]);
    expect(window.showErrorMessage).toHaveBeenCalledWith(
      "Loading the datapoints of Test switch:1 failed. CCU unreachable (refused).",
    );
  });

  test("datapoints discarded by a clear show no error", async () => {
    const loader = new InventoryLoader(vi.fn());
    await loader.load(runnerAnswering(DEVICE_ID_ANSWER, DEVICE_ANSWER));
    const tree = new InventoryTree(loader);
    const channel = await aChannelNode(tree);
    loader.clear();

    const children = await tree.getChildren(channel);

    expect([children, window.showErrorMessage.mock.calls]).toStrictEqual([[], []]);
  });

  test("expanding a failed channel again asks VS Code to fetch its children anew, once", async () => {
    const tree = await aTree(UNREACHABLE);
    const channel = await aChannelNode(tree);
    await tree.getChildren(channel);

    tree.retryFailedChannel(channel);
    tree.retryFailedChannel(channel);

    expect(firstEventEmitter().fire.mock.calls).toStrictEqual([[channel]]);
  });

  test("expanding a channel that didn't fail fetches nothing anew", async () => {
    const tree = await aTree(DATAPOINT_ANSWER);
    const channel = await aChannelNode(tree);
    await tree.getChildren(channel);

    tree.retryFailedChannel(channel);

    expect(firstEventEmitter().fire).not.toHaveBeenCalled();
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
