import { SystemScheduler } from "@vscode-homematic-yaml-programs/core";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { DEACTIVATE_LIMIT_MS, Extension } from "../../src/extension";
import { methodsCalled, success } from "../support/ccuFakes";
import { commands, window, workspace } from "../support/vscodeMock";
import type { JsonRpcClient } from "@vscode-homematic-yaml-programs/core";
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

function registeredCommand(id: string): () => Promise<void> {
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
    workspace.getConfiguration.mockReturnValue({
      get: () => [{ name: "Home", url: "https://ccu.local", username: "Admin" }],
    });
    call = vi.fn<JsonRpcClient["call"]>().mockResolvedValue(success("abc"));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  test("activating registers the commands, to be disposed with the extension", () => {
    const context = anExtensionContext();

    anExtension().activate(context);

    expect([commands.registerCommand.mock.calls.map(([id]) => id), context.subscriptions.length]).toStrictEqual([
      ["homematicYamlPrograms.connect", "homematicYamlPrograms.disconnect", "homematicYamlPrograms.forgetPassword"],
      4,
    ]);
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
    call.mockResolvedValueOnce({ kind: "unreachable", message: "timed out" });

    await vi.advanceTimersToNextTimerAsync();

    expect([window.showWarningMessage.mock.calls, statusBarItem.text]).toStrictEqual([
      [["Lost the connection to Home: the CCU can't be reached (timed out).", "Reconnect"]],
      "$(plug) Home",
    ]);
  });

  test("a lost session with the offer dismissed stays disconnected", async () => {
    vi.useFakeTimers();
    anExtension().activate(anExtensionContext());
    await registeredCommand("homematicYamlPrograms.connect")();
    call.mockResolvedValueOnce({ kind: "unreachable", message: "timed out" });

    await vi.advanceTimersToNextTimerAsync();

    expect(statusBarItem.text).toBe("$(debug-disconnect) CCU");
  });
});
