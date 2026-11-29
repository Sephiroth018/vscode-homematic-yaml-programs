import { assert, vi } from "vitest";
import { EventEmitter, window, workspace } from "./vscodeMock";
import type { Mock } from "vitest";

/** Gives the profiles setting the entries, in the user settings, and returns the configuration's mocked update. */
export function givenProfiles(...entries: readonly unknown[]): Mock {
  const update = vi.fn();
  workspace.getConfiguration.mockReturnValue({
    get: () => entries,
    inspect: () => ({ key: "profiles", globalValue: entries }),
    update,
  });
  return update;
}

/** Gives the profiles setting its values in the user and the workspace settings, and returns the mocked update. */
export function givenSettingValues(values: {
  readonly globalValue?: unknown;
  readonly workspaceValue?: unknown;
}): Mock {
  const update = vi.fn();
  workspace.getConfiguration.mockReturnValue({ inspect: () => ({ key: "profiles", ...values }), update });
  return update;
}

/** Answers the next input boxes with the inputs, in turn. */
export function givenInputs(...inputs: readonly string[]): void {
  inputs.forEach((input) => window.showInputBox.mockResolvedValueOnce(input));
}

/** Answers the next quick picks with the choices of these labels, in turn. */
export function givenPicks(...labels: readonly string[]): void {
  labels.forEach((label) =>
    window.showQuickPick.mockImplementationOnce((choices: readonly { readonly label: string }[]) =>
      Promise.resolve(choices.find((choice) => choice.label === label)),
    ),
  );
}

/** Returns the event emitter created as the given one, counted from 0. */
export function eventEmitter(index: number): { readonly event: Mock; readonly fire: Mock; readonly dispose: Mock } {
  const emitter = EventEmitter.mock.results[index];
  assert(emitter?.type === "return", "no such event emitter was created");
  return emitter.value;
}

/** Returns the first event emitter created, such as the profiles view's change event. */
export function firstEventEmitter(): ReturnType<typeof eventEmitter> {
  return eventEmitter(0);
}
