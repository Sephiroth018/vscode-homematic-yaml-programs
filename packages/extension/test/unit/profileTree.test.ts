import { assert, describe, expect, test, vi } from "vitest";
import { ProfileTree } from "../../src/profileTree";
import { aConnection, aProfile, callAnswering, success } from "../support/ccuFakes";
import { EventEmitter, workspace } from "../support/vscodeMock";
import type { Connection } from "../../src/connection";
import type { Profile } from "../../src/profiles";

vi.mock("vscode", () => import("../support/vscodeMock"));

async function aConnectionTo(profile: Profile): Promise<Connection> {
  const { connection } = aConnection(callAnswering(success("abc")));
  await connection.connect(profile, "secret");
  return connection;
}

describe("ProfileTree", () => {
  test("the root has the setting's profiles", () => {
    workspace.getConfiguration.mockReturnValue({
      get: () => [{ name: "Home", url: "https://ccu.local", username: "Admin" }, "invalid"],
    });

    expect(new ProfileTree(() => ({ kind: "disconnected" })).getChildren()).toStrictEqual([aProfile()]);
  });

  test("a profile has no children", () => {
    expect(new ProfileTree(() => ({ kind: "disconnected" })).getChildren(aProfile())).toStrictEqual([]);
  });

  test("a profile's item shows its name, URL and user", () => {
    const item = new ProfileTree(() => ({ kind: "disconnected" })).getTreeItem(aProfile());

    expect(item).toMatchObject({
      label: "Home",
      description: "https://ccu.local",
      tooltip: "Admin on https://ccu.local",
    });
  });

  test("a profile while disconnected shows it", () => {
    const item = new ProfileTree(() => ({ kind: "disconnected" })).getTreeItem(aProfile());

    expect(item).toMatchObject({ iconPath: { id: "debug-disconnect" }, contextValue: "disconnectedProfile" });
  });

  test("the profile being connected to shows it", () => {
    const { connection } = aConnection(callAnswering().mockReturnValueOnce(new Promise(() => undefined)));
    void connection.connect(aProfile(), "secret");

    const item = new ProfileTree(() => connection.state).getTreeItem(aProfile());

    expect(item).toMatchObject({ iconPath: { id: "sync~spin" }, contextValue: "connectingProfile" });
  });

  test("the connected profile shows it", async () => {
    const connection = await aConnectionTo(aProfile());

    const item = new ProfileTree(() => connection.state).getTreeItem(aProfile());

    expect(item).toMatchObject({ iconPath: { id: "plug" }, contextValue: "connectedProfile" });
  });

  test("a profile while connected to another shows it disconnected", async () => {
    const connection = await aConnectionTo(aProfile({ name: "Garden" }));

    const item = new ProfileTree(() => connection.state).getTreeItem(aProfile());

    expect(item).toMatchObject({ iconPath: { id: "debug-disconnect" }, contextValue: "disconnectedProfile" });
  });

  test("refreshing fires the change event the tree offers", () => {
    const tree = new ProfileTree(() => ({ kind: "disconnected" }));

    tree.refresh();

    const [emitter] = EventEmitter.mock.results;
    assert(emitter?.type === "return");
    expect([tree.onDidChangeTreeData, emitter.value.fire.mock.calls.length]).toStrictEqual([emitter.value.event, 1]);
  });
});
