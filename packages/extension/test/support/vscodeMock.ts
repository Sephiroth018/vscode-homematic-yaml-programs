import { vi } from "vitest";
import type { Mock } from "vitest";
import type { Disposable } from "vscode";

type MockedMembers<Name extends string> = Readonly<Record<Name, Mock>>;

// The parts of the VS Code API the extension uses, for vi.mock("vscode"): no "vscode" module exists outside VS Code.
export const window: MockedMembers<
  | "createStatusBarItem"
  | "showErrorMessage"
  | "showInformationMessage"
  | "showInputBox"
  | "showQuickPick"
  | "showWarningMessage"
> = {
  createStatusBarItem: vi.fn(),
  showErrorMessage: vi.fn(),
  showInformationMessage: vi.fn(),
  showInputBox: vi.fn(),
  showQuickPick: vi.fn(),
  showWarningMessage: vi.fn(),
};

export const workspace: MockedMembers<"getConfiguration"> = {
  getConfiguration: vi.fn(),
};

export const commands = {
  executeCommand: vi.fn<(command: string, ...rest: readonly unknown[]) => Promise<unknown>>(),
  registerCommand: vi.fn<(command: string, callback: () => Promise<void>) => Disposable>(),
};

// eslint-disable-next-line @typescript-eslint/naming-convention -- mirrors the VS Code API's enum.
export const StatusBarAlignment = { Left: 1, Right: 2 } as const;
