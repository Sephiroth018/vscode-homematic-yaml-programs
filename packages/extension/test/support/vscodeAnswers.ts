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

/** Answers the next input boxes with the inputs, in turn. */
export function givenInputs(...inputs: readonly string[]): void {
  inputs.forEach((input) => window.showInputBox.mockResolvedValueOnce(input));
}

/** Returns the first event emitter created, such as the profiles view's change event. */
export function firstEventEmitter(): { readonly event: Mock; readonly fire: Mock; readonly dispose: Mock } {
  const [emitter] = EventEmitter.mock.results;
  assert(emitter?.type === "return", "no event emitter was created");
  return emitter.value;
}
