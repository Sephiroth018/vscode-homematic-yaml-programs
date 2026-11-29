import { describe, expect, test, vi } from "vitest";
import { activate, deactivate } from "../../src/index";
import { commands, window } from "../support/vscodeMock";
import type { ExtensionContext } from "vscode";

vi.mock("vscode", () => import("../support/vscodeMock"));

describe("index", () => {
  test("the entry points activate and deactivate the extension", async () => {
    window.createStatusBarItem.mockReturnValue({ show: vi.fn(), dispose: vi.fn() });
    window.createTreeView.mockReturnValue({ onDidExpandElement: vi.fn(), dispose: vi.fn() });
    // The extension uses only these two members of its context.
    const context = { subscriptions: [], secrets: {} } as unknown as ExtensionContext;

    activate(context);
    await deactivate();

    expect(commands.registerCommand).toHaveBeenCalledTimes(9);
  });
});
