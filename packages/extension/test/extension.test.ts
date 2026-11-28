import { createNodeHttpTransport } from "@vscode-homematic-yaml-programs/core";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { createExtension } from "../src/extension";
import { resultAnswer } from "./support/ccuFakes";
import { commands, window, workspace } from "./support/vscodeMock";
import type { HttpTransport } from "@vscode-homematic-yaml-programs/core";
import type { ExtensionContext } from "vscode";
import type { PostMock } from "./support/ccuFakes";

vi.mock("vscode", () => import("./support/vscodeMock"));
// The transport is the boundary to the CCU.
vi.mock(import("@vscode-homematic-yaml-programs/core"), async (importOriginal) => ({
  ...(await importOriginal()),
  createNodeHttpTransport: vi.fn(),
}));

const RENEW_INTERVAL_MS = 300_000;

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

describe("createExtension", () => {
  let statusBarItem: FakeStatusBarItem;
  let post: PostMock;

  beforeEach(() => {
    statusBarItem = { text: "", command: undefined, show: vi.fn(), dispose: vi.fn() };
    window.createStatusBarItem.mockReturnValue(statusBarItem);
    workspace.getConfiguration.mockReturnValue({
      get: () => [{ name: "Home", url: "https://ccu.local", username: "Admin" }],
    });
    post = vi.fn<HttpTransport["post"]>().mockResolvedValue(resultAnswer("abc"));
    vi.mocked(createNodeHttpTransport).mockReturnValue({ post });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  test("activating registers the commands, to be disposed with the extension", () => {
    const context = anExtensionContext();

    createExtension().activate(context);

    expect([commands.registerCommand.mock.calls.map(([id]) => id), context.subscriptions.length]).toStrictEqual([
      ["homematicYamlPrograms.connect", "homematicYamlPrograms.disconnect", "homematicYamlPrograms.forgetPassword"],
      4,
    ]);
  });

  test("activating shows the status bar item", () => {
    createExtension().activate(anExtensionContext());

    expect(statusBarItem.show).toHaveBeenCalledOnce();
  });

  test("the disconnect command logs out", async () => {
    createExtension().activate(anExtensionContext());
    await registeredCommand("homematicYamlPrograms.connect")();

    await registeredCommand("homematicYamlPrograms.disconnect")();

    expect(statusBarItem.text).toBe("$(debug-disconnect) CCU");
  });

  test("the forget password command deletes the stored password", async () => {
    const deleteSecret = vi.fn();
    createExtension().activate(anExtensionContext(deleteSecret));

    await registeredCommand("homematicYamlPrograms.forgetPassword")();

    expect(deleteSecret).toHaveBeenCalledOnce();
  });

  test("the status bar item follows the connection", async () => {
    createExtension().activate(anExtensionContext());

    await registeredCommand("homematicYamlPrograms.connect")();

    expect([statusBarItem.text, statusBarItem.command]).toStrictEqual([
      "$(plug) Home",
      "homematicYamlPrograms.disconnect",
    ]);
  });

  test("deactivating logs out", async () => {
    const extension = createExtension();
    extension.activate(anExtensionContext());
    await registeredCommand("homematicYamlPrograms.connect")();

    await extension.deactivate();

    expect(post.mock.calls[1]?.[1]).toContain('"method":"Session.logout"');
  });

  test("deactivating before activating does nothing", async () => {
    await expect(createExtension().deactivate()).resolves.toBeUndefined();
  });

  test("a lost session offers to reconnect", async () => {
    vi.useFakeTimers();
    window.showWarningMessage.mockResolvedValue("Reconnect");
    createExtension().activate(anExtensionContext());
    await registeredCommand("homematicYamlPrograms.connect")();
    post.mockResolvedValueOnce({ kind: "unreachable", message: "timed out" });

    await vi.advanceTimersByTimeAsync(RENEW_INTERVAL_MS);

    expect([window.showWarningMessage.mock.calls, statusBarItem.text]).toStrictEqual([
      [["Lost the connection to Home: the CCU can't be reached (timed out).", "Reconnect"]],
      "$(plug) Home",
    ]);
  });

  test("a lost session with the offer dismissed stays disconnected", async () => {
    vi.useFakeTimers();
    createExtension().activate(anExtensionContext());
    await registeredCommand("homematicYamlPrograms.connect")();
    post.mockResolvedValueOnce({ kind: "unreachable", message: "timed out" });

    await vi.advanceTimersByTimeAsync(RENEW_INTERVAL_MS);

    expect(statusBarItem.text).toBe("$(debug-disconnect) CCU");
  });
});
