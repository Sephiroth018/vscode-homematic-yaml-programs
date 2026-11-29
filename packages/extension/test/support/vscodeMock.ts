import { vi } from "vitest";
import type { Mock } from "vitest";
import type { ConfigurationChangeEvent, Disposable, InputBoxOptions, ProgressOptions, TreeViewOptions } from "vscode";

type MockedMembers<Name extends string> = Readonly<Record<Name, Mock>>;

/** The tree view `createTreeView` returns, as much of it as the extension uses. */
export interface TreeViewMock {
  readonly onDidExpandElement: Mock<(listener: (event: { readonly element: unknown }) => void) => Disposable>;
  readonly dispose: Mock<() => void>;
}

// The parts of the VS Code API the extension uses, for vi.mock("vscode"): no "vscode" module exists outside VS Code.
export const window: MockedMembers<
  | "createStatusBarItem"
  | "registerTreeDataProvider"
  | "showErrorMessage"
  | "showInformationMessage"
  | "showQuickPick"
  | "showWarningMessage"
> & {
  readonly createTreeView: Mock<(viewId: string, options: TreeViewOptions<unknown>) => TreeViewMock>;
  readonly showInputBox: Mock<(options: InputBoxOptions) => Promise<string | undefined>>;
  readonly withProgress: Mock<(options: ProgressOptions, task: () => Promise<unknown>) => Promise<unknown>>;
} = {
  createStatusBarItem: vi.fn(),
  createTreeView: vi.fn(),
  registerTreeDataProvider: vi.fn(),
  showErrorMessage: vi.fn(),
  showInformationMessage: vi.fn(),
  showInputBox: vi.fn(),
  showQuickPick: vi.fn(),
  showWarningMessage: vi.fn(),
  withProgress: vi.fn(),
};

export const workspace: MockedMembers<"getConfiguration"> & {
  readonly onDidChangeConfiguration: Mock<
    (listener: (change: Pick<ConfigurationChangeEvent, "affectsConfiguration">) => void) => Disposable
  >;
} = {
  getConfiguration: vi.fn(),
  onDidChangeConfiguration: vi.fn(),
};

export const commands = {
  executeCommand: vi.fn<(command: string, ...rest: readonly unknown[]) => Promise<unknown>>(),
  registerCommand: vi.fn<(command: string, callback: (...rest: readonly unknown[]) => Promise<void>) => Disposable>(),
};

// A plain function, as no test asserts on its calls: the tests see the English messages, with their arguments.
export const l10n = {
  t: (message: string, ...args: readonly (string | number | boolean)[]): string =>
    message.replaceAll(/\{(\d+)\}/g, (placeholder, index: string) => String(args[Number(index)] ?? placeholder)),
};

// The classes are mocked by functions, which `new` can call, that return their instance's members.

// eslint-disable-next-line @typescript-eslint/naming-convention -- mirrors the VS Code API's class.
export const EventEmitter: Mock<() => { readonly event: Mock; readonly fire: Mock; readonly dispose: Mock }> = vi.fn(
  function () {
    return { event: vi.fn(), fire: vi.fn(), dispose: vi.fn() };
  },
);

// eslint-disable-next-line @typescript-eslint/naming-convention -- mirrors the VS Code API's class.
export const ThemeIcon: Mock<(id: string) => { readonly id: string }> = vi.fn(function (id: string) {
  return { id };
});

// eslint-disable-next-line @typescript-eslint/naming-convention -- mirrors the VS Code API's class.
export const TreeItem: Mock<(label: string, collapsibleState: number) => object> = vi.fn(function (
  label: string,
  collapsibleState: number,
) {
  return { label, collapsibleState };
});

// eslint-disable-next-line @typescript-eslint/naming-convention -- mirrors the VS Code API's enum.
export const ProgressLocation = { Window: 10 } as const;

// eslint-disable-next-line @typescript-eslint/naming-convention -- mirrors the VS Code API's enum.
export const StatusBarAlignment = { Left: 1, Right: 2 } as const;

// eslint-disable-next-line @typescript-eslint/naming-convention -- mirrors the VS Code API's enum.
export const TreeItemCollapsibleState = { None: 0, Collapsed: 1, Expanded: 2 } as const;

// eslint-disable-next-line @typescript-eslint/naming-convention -- mirrors the VS Code API's enum.
export const ConfigurationTarget = { Global: 1, Workspace: 2, WorkspaceFolder: 3 } as const;
