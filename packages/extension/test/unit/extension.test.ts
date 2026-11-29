import { SystemScheduler } from "@vscode-homematic-yaml-programs/core";
import { afterEach, assert, beforeEach, describe, expect, test, vi } from "vitest";
import { DEACTIVATE_LIMIT_MS, Extension } from "../../src/extension";
import { aProfile, HOME_ENTRY, methodsCalled, success } from "../support/ccuFakes";
import { DEVICE_ID_LINE, DEVICE_LINES, scriptOutput, UNREACHABLE } from "../support/inventoryFakes";
import { firstEventEmitter, givenProfiles } from "../support/vscodeAnswers";
import { commands, EventEmitter, window, workspace } from "../support/vscodeMock";
import type { JsonRpcClient } from "@vscode-homematic-yaml-programs/core";
import type { Mock } from "vitest";
import type { ExtensionContext } from "vscode";
import type { CallMock } from "../support/ccuFakes";
import type { TreeViewMock } from "../support/vscodeMock";

vi.mock("vscode", () => import("../support/vscodeMock"));

interface FakeStatusBarItem {
  text: string;
  command: string | undefined;
  readonly show: () => void;
  readonly dispose: () => void;
}

function anExtensionContext(deleteSecret = vi.fn()): ExtensionContext {
  // The extension uses only these two members of its context.
  return {
    subscriptions: [],
    secrets: { get: vi.fn().mockResolvedValue("secret"), store: vi.fn(), delete: deleteSecret },
  } as unknown as ExtensionContext;
}

/** Returns the mocked fire of the profiles view's change event. */
function profileViewChanges(): Mock {
  return firstEventEmitter().fire;
}

function registeredCommand(id: string): (...rest: readonly unknown[]) => Promise<void> {
  const registration = commands.registerCommand.mock.calls.find(([registeredId]) => registeredId === id);
  if (registration === undefined) {
    throw new Error(`${id} is not registered`);
  }
  return registration[1];
}

/** Returns the values the inventory's context key was set to, in order. */
function inventoryContexts(): readonly unknown[] {
  return commands.executeCommand.mock.calls.flatMap(([id, key, value]) =>
    id === "setContext" && key === "homematicYamlPrograms.inventoryState" ? [value] : [],
  );
}

describe("Extension", () => {
  let statusBarItem: FakeStatusBarItem;
  let devicesView: TreeViewMock;
  let call: CallMock;

  function anExtension(): Extension {
    return new Extension({ createClient: () => ({ call }), scheduler: new SystemScheduler() });
  }

  beforeEach(() => {
    statusBarItem = { text: "", command: undefined, show: vi.fn(), dispose: vi.fn() };
    window.createStatusBarItem.mockReturnValue(statusBarItem);
    devicesView = { onDidExpandElement: vi.fn(), dispose: vi.fn() };
    window.createTreeView.mockReturnValue(devicesView);
    window.withProgress.mockImplementation((_options, task) => task());
    givenProfiles(HOME_ENTRY);
    // The inventory's scripts find no devices; the login gets its session ID.
    call = vi
      .fn<JsonRpcClient["call"]>()
      .mockImplementation((method) => Promise.resolve(success(method === "ReGa.runScript" ? scriptOutput() : "abc")));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  test("activating registers the commands, to be disposed with the extension", () => {
    const context = anExtensionContext();

    anExtension().activate(context);

    expect([commands.registerCommand.mock.calls.map(([id]) => id), context.subscriptions.length]).toStrictEqual([
      [
        "homematicYamlPrograms.connect",
        "homematicYamlPrograms.disconnect",
        "homematicYamlPrograms.removePassword",
        "homematicYamlPrograms.addProfile",
        "homematicYamlPrograms.editProfile",
        "homematicYamlPrograms.removeProfile",
        "homematicYamlPrograms.showProfiles",
        "homematicYamlPrograms.editProfilesJson",
        "homematicYamlPrograms.refreshInventory",
      ],
      16,
    ]);
  });

  test("activating shows the devices in their view, and no inventory", () => {
    anExtension().activate(anExtensionContext());

    expect(window.createTreeView.mock.calls.map(([id]) => id)).toStrictEqual(["homematicYamlPrograms.devices"]);
    expect(inventoryContexts()).toStrictEqual(["none"]);
  });

  test("expanding a channel whose datapoints failed to load asks the view to fetch them again", async () => {
    call
      .mockResolvedValueOnce(success("abc"))
      .mockResolvedValueOnce(success(scriptOutput(DEVICE_ID_LINE)))
      .mockResolvedValueOnce(success(scriptOutput(...DEVICE_LINES)))
      .mockResolvedValueOnce(UNREACHABLE);
    anExtension().activate(anExtensionContext());
    await registeredCommand("homematicYamlPrograms.connect")();
    await vi.waitFor(() => {
      expect(inventoryContexts().at(-1)).toBe("loaded");
    });
    const provider = window.createTreeView.mock.calls[0]?.[1].treeDataProvider;
    assert(provider !== undefined, "no tree view is created");
    const [device] = (await provider.getChildren()) ?? [];
    const [channel] = (await provider.getChildren(device)) ?? [];
    await provider.getChildren(channel);
    const onExpand = devicesView.onDidExpandElement.mock.lastCall?.[0];
    assert(onExpand !== undefined, "no expand listener is registered");

    onExpand({ element: channel });

    const emitters = EventEmitter.mock.results.flatMap((created) => (created.type === "return" ? [created.value] : []));
    const treeChanges = emitters.find((emitter) => emitter.event === provider.onDidChangeTreeData);
    expect(treeChanges?.fire).toHaveBeenLastCalledWith(channel);
  });

  test("connecting loads the inventory, with progress in the status bar", async () => {
    anExtension().activate(anExtensionContext());

    await registeredCommand("homematicYamlPrograms.connect")();

    await vi.waitFor(() => {
      expect(inventoryContexts()).toStrictEqual(["none", "loading", "loaded"]);
    });
    expect(window.withProgress).toHaveBeenCalledWith(
      { location: 10, title: "Loading inventory" },
      expect.any(Function),
    );
  });

  test("disconnecting clears the inventory", async () => {
    anExtension().activate(anExtensionContext());
    await registeredCommand("homematicYamlPrograms.connect")();

    await registeredCommand("homematicYamlPrograms.disconnect")();

    expect(inventoryContexts().at(-1)).toBe("none");
  });

  test("the refresh command loads the inventory again", async () => {
    anExtension().activate(anExtensionContext());
    await registeredCommand("homematicYamlPrograms.connect")();

    await registeredCommand("homematicYamlPrograms.refreshInventory")();

    expect(methodsCalled(call).filter((method) => method === "ReGa.runScript")).toHaveLength(2);
  });

  test("the refresh command while disconnected loads nothing", async () => {
    anExtension().activate(anExtensionContext());

    await registeredCommand("homematicYamlPrograms.refreshInventory")();

    expect(window.withProgress).not.toHaveBeenCalled();
  });

  test("a failed load offers to retry, and retrying loads again", async () => {
    window.showErrorMessage.mockResolvedValueOnce("Retry");
    call.mockResolvedValueOnce(success("abc")).mockResolvedValueOnce(UNREACHABLE);
    anExtension().activate(anExtensionContext());

    await registeredCommand("homematicYamlPrograms.connect")();

    await vi.waitFor(() => {
      expect(inventoryContexts()).toStrictEqual(["none", "loading", "failed", "loading", "loaded"]);
    });
    expect(window.showErrorMessage).toHaveBeenCalledWith(
      "Loading the inventory of Home failed. CCU unreachable (refused).",
      "Retry",
    );
  });

  test("a failed load with the offer dismissed stays failed", async () => {
    call.mockResolvedValueOnce(success("abc")).mockResolvedValueOnce(UNREACHABLE);
    anExtension().activate(anExtensionContext());

    await registeredCommand("homematicYamlPrograms.connect")();

    await vi.waitFor(() => {
      expect(window.showErrorMessage).toHaveBeenCalledOnce();
    });
    expect(inventoryContexts().at(-1)).toBe("failed");
  });

  test("activating shows the profiles in their view", () => {
    anExtension().activate(anExtensionContext());

    expect(window.registerTreeDataProvider).toHaveBeenCalledWith("homematicYamlPrograms.profiles", expect.any(Object));
  });

  test.each([
    { scenario: "the profiles setting", isAffected: true, refreshes: 1 },
    { scenario: "another setting", isAffected: false, refreshes: 0 },
  ])("a change of $scenario refreshes the profiles view $refreshes times", ({ isAffected, refreshes }) => {
    anExtension().activate(anExtensionContext());
    const onChange = workspace.onDidChangeConfiguration.mock.lastCall?.[0];
    assert(onChange !== undefined, "no configuration listener is registered");

    onChange({ affectsConfiguration: (section: string) => isAffected && section === "homematicYamlPrograms.profiles" });

    expect(profileViewChanges()).toHaveBeenCalledTimes(refreshes);
  });

  test("a change of the connected profile in the setting logs out", async () => {
    anExtension().activate(anExtensionContext());
    await registeredCommand("homematicYamlPrograms.connect")();
    const onChange = workspace.onDidChangeConfiguration.mock.lastCall?.[0];
    assert(onChange !== undefined, "no configuration listener is registered");
    givenProfiles({ ...HOME_ENTRY, name: "Office" });

    onChange({ affectsConfiguration: () => true });

    await vi.waitFor(() => {
      expect(methodsCalled(call)).toStrictEqual(["Session.login", "ReGa.runScript", "Session.logout"]);
    });
  });

  test("the profiles view follows the connection", async () => {
    anExtension().activate(anExtensionContext());

    await registeredCommand("homematicYamlPrograms.connect")();

    expect(profileViewChanges()).toHaveBeenCalledTimes(2);
  });

  test("activating shows the status bar item", () => {
    anExtension().activate(anExtensionContext());

    expect(statusBarItem.show).toHaveBeenCalledOnce();
  });

  test("the disconnect command logs out", async () => {
    anExtension().activate(anExtensionContext());
    await registeredCommand("homematicYamlPrograms.connect")();

    await registeredCommand("homematicYamlPrograms.disconnect")();

    expect(statusBarItem.text).toBe("$(debug-disconnect) CCU");
  });

  test("the remove password command deletes the stored password", async () => {
    const deleteSecret = vi.fn();
    anExtension().activate(anExtensionContext(deleteSecret));

    await registeredCommand("homematicYamlPrograms.removePassword")();

    expect(deleteSecret).toHaveBeenCalledOnce();
  });

  test("the connect command connects to the profile it's given", async () => {
    anExtension().activate(anExtensionContext());

    await registeredCommand("homematicYamlPrograms.connect")(aProfile({ name: "Garden" }));

    expect(statusBarItem.text).toBe("$(plug) Garden");
  });

  test("the add profile command asks for a profile", async () => {
    anExtension().activate(anExtensionContext());

    await registeredCommand("homematicYamlPrograms.addProfile")();

    expect(window.showInputBox).toHaveBeenCalledWith(expect.objectContaining({ title: "Add Profile" }));
  });

  test("the edit profile command edits the profile it's given", async () => {
    anExtension().activate(anExtensionContext());

    await registeredCommand("homematicYamlPrograms.editProfile")(aProfile());

    expect(window.showInputBox).toHaveBeenCalledWith(expect.objectContaining({ title: "Edit Profile Home" }));
  });

  test("the remove profile command asks to remove the profile it's given", async () => {
    anExtension().activate(anExtensionContext());

    await registeredCommand("homematicYamlPrograms.removeProfile")(aProfile({ name: "Garden" }));

    expect(window.showWarningMessage).toHaveBeenCalledWith("Remove profile Garden?", expect.anything(), "Remove");
  });

  test.each([
    { command: "homematicYamlPrograms.showProfiles", runs: "homematicYamlPrograms.profiles.focus" },
    { command: "homematicYamlPrograms.editProfilesJson", runs: "workbench.action.openSettingsJson" },
  ])("the command $command runs $runs", async ({ command, runs }) => {
    anExtension().activate(anExtensionContext());

    await registeredCommand(command)();

    // Activating sets the inventory's context key.
    expect(commands.executeCommand.mock.calls.map(([id]) => id)).toStrictEqual(["setContext", runs]);
  });

  test("the status bar item follows the connection", async () => {
    anExtension().activate(anExtensionContext());

    await registeredCommand("homematicYamlPrograms.connect")();

    expect([statusBarItem.text, statusBarItem.command]).toStrictEqual([
      "$(plug) Home",
      "homematicYamlPrograms.disconnect",
    ]);
  });

  test("deactivating logs out", async () => {
    const extension = anExtension();
    extension.activate(anExtensionContext());
    await registeredCommand("homematicYamlPrograms.connect")();

    await extension.deactivate();

    expect(methodsCalled(call)).toStrictEqual(["Session.login", "ReGa.runScript", "Session.logout"]);
  });

  test("deactivating stops waiting for the logout at VS Code's limit", async () => {
    vi.useFakeTimers();
    const extension = anExtension();
    extension.activate(anExtensionContext());
    await registeredCommand("homematicYamlPrograms.connect")();
    call.mockReturnValueOnce(new Promise(() => undefined));
    const deactivated = vi.fn();

    void extension.deactivate().then(deactivated);
    await vi.advanceTimersByTimeAsync(DEACTIVATE_LIMIT_MS);

    expect(deactivated).toHaveBeenCalledOnce();
  });

  test("deactivating before activating does nothing", async () => {
    await expect(anExtension().deactivate()).resolves.toBeUndefined();
  });

  test("a lost session offers to reconnect", async () => {
    vi.useFakeTimers();
    window.showWarningMessage.mockResolvedValue("Reconnect");
    anExtension().activate(anExtensionContext());
    await registeredCommand("homematicYamlPrograms.connect")();
    call.mockResolvedValueOnce({ kind: "rpcError", code: 400, message: "access denied" });

    await vi.advanceTimersToNextTimerAsync();

    expect([window.showWarningMessage.mock.calls, statusBarItem.text]).toStrictEqual([
      [["Connection to Home lost. CCU error 400 (access denied).", "Reconnect"]],
      "$(plug) Home",
    ]);
  });

  test("reconnecting after the profile changed reports it and stays disconnected", async () => {
    vi.useFakeTimers();
    window.showWarningMessage.mockImplementationOnce(() => {
      givenProfiles({ ...HOME_ENTRY, username: "Other" });
      return Promise.resolve("Reconnect");
    });
    anExtension().activate(anExtensionContext());
    await registeredCommand("homematicYamlPrograms.connect")();
    call.mockResolvedValueOnce({ kind: "rpcError", code: 400, message: "access denied" });

    await vi.advanceTimersToNextTimerAsync();

    expect([window.showWarningMessage.mock.calls.at(-1), statusBarItem.text]).toStrictEqual([
      ["Cancelled: profile Home has changed."],
      "$(debug-disconnect) CCU",
    ]);
  });

  test("a lost session with the offer dismissed stays disconnected", async () => {
    vi.useFakeTimers();
    anExtension().activate(anExtensionContext());
    await registeredCommand("homematicYamlPrograms.connect")();
    call.mockResolvedValueOnce({ kind: "rpcError", code: 400, message: "access denied" });

    await vi.advanceTimersToNextTimerAsync();

    expect(statusBarItem.text).toBe("$(debug-disconnect) CCU");
  });
});
