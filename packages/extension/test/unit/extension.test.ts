import { SystemScheduler } from "@vscode-homematic-yaml-programs/core";
import { afterEach, assert, beforeEach, describe, expect, test, vi } from "vitest";
import { DEACTIVATE_LIMIT_MS, Extension } from "../../src/extension";
import { aProfile, HOME_ENTRY, methodsCalled, success } from "../support/ccuFakes";
import { firstEventEmitter, givenProfiles } from "../support/vscodeAnswers";
import { commands, window, workspace } from "../support/vscodeMock";
import type { JsonRpcClient } from "@vscode-homematic-yaml-programs/core";
import type { Mock } from "vitest";
import type { ExtensionContext } from "vscode";
import type { CallMock } from "../support/ccuFakes";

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

describe("Extension", () => {
  let statusBarItem: FakeStatusBarItem;
  let call: CallMock;

  function anExtension(): Extension {
    return new Extension({ createClient: () => ({ call }), scheduler: new SystemScheduler() });
  }

  beforeEach(() => {
    statusBarItem = { text: "", command: undefined, show: vi.fn(), dispose: vi.fn() };
    window.createStatusBarItem.mockReturnValue(statusBarItem);
    givenProfiles(HOME_ENTRY);
    call = vi.fn<JsonRpcClient["call"]>().mockResolvedValue(success("abc"));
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
        "homematicYamlPrograms.forgetPassword",
        "homematicYamlPrograms.addProfile",
        "homematicYamlPrograms.editProfile",
        "homematicYamlPrograms.removeProfile",
        "homematicYamlPrograms.showProfiles",
        "homematicYamlPrograms.editProfilesJson",
      ],
      12,
    ]);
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
      expect(methodsCalled(call)).toStrictEqual(["Session.login", "Session.logout"]);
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

  test("the forget password command deletes the stored password", async () => {
    const deleteSecret = vi.fn();
    anExtension().activate(anExtensionContext(deleteSecret));

    await registeredCommand("homematicYamlPrograms.forgetPassword")();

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

    expect(window.showInputBox).toHaveBeenCalledWith(expect.objectContaining({ title: "Add CCU Profile" }));
  });

  test("the edit profile command edits the profile it's given", async () => {
    anExtension().activate(anExtensionContext());

    await registeredCommand("homematicYamlPrograms.editProfile")(aProfile());

    expect(window.showInputBox).toHaveBeenCalledWith(expect.objectContaining({ title: "Edit CCU Profile Home" }));
  });

  test("the remove profile command asks to remove the profile it's given", async () => {
    anExtension().activate(anExtensionContext());

    await registeredCommand("homematicYamlPrograms.removeProfile")(aProfile({ name: "Garden" }));

    expect(window.showWarningMessage).toHaveBeenCalledWith(
      "Remove the CCU profile Garden?",
      expect.anything(),
      "Remove",
    );
  });

  test.each([
    { command: "homematicYamlPrograms.showProfiles", runs: "homematicYamlPrograms.profiles.focus" },
    { command: "homematicYamlPrograms.editProfilesJson", runs: "workbench.action.openSettingsJson" },
  ])("the command $command runs $runs", async ({ command, runs }) => {
    anExtension().activate(anExtensionContext());

    await registeredCommand(command)();

    expect(commands.executeCommand.mock.calls.map(([id]) => id)).toStrictEqual([runs]);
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

    expect(methodsCalled(call)).toStrictEqual(["Session.login", "Session.logout"]);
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
      [["Lost the connection to Home: the CCU returned error 400 (access denied).", "Reconnect"]],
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
      ["The CCU profile Home changed in the meantime, so nothing was done."],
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
