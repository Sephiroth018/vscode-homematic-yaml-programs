import { fetchDevices } from "@vscode-homematic-yaml-programs/core";
import type { Device, InventoryResult, JsonRpcCallFailure, ScriptRunner } from "@vscode-homematic-yaml-programs/core";

export type InventoryState =
  | { readonly kind: "none" }
  | { readonly kind: "loading" }
  | { readonly kind: "loaded" }
  | { readonly kind: "failed"; readonly failure: JsonRpcCallFailure };

/** A load's result, or that a clear or a newer load made it obsolete while it was under way. */
type LoadResult = InventoryResult<readonly Device[]> | { readonly kind: "discarded" };

/** The connected CCU's inventory: its devices with their channels and datapoints. */
export class InventoryLoader {
  readonly #onStateChange: (state: InventoryState) => void;
  #state: InventoryState = { kind: "none" };
  #devices: readonly Device[] = [];
  /** Identifies the load under way, until a clear or a newer load replaces it. */
  #currentLoad: symbol | undefined;

  constructor(onStateChange: (state: InventoryState) => void) {
    this.#onStateChange = onStateChange;
  }

  get state(): InventoryState {
    return this.#state;
  }

  /** The devices of the last load that succeeded since the last clear; a newer load or a failed one keeps them. */
  get devices(): readonly Device[] {
    return this.#devices;
  }

  /** Loads the devices anew through the runner. */
  async load(runner: ScriptRunner): Promise<LoadResult> {
    const load = Symbol();
    this.#currentLoad = load;
    this.#setState({ kind: "loading" });
    const result = await fetchDevices(runner);
    if (this.#currentLoad !== load) {
      return { kind: "discarded" };
    }
    if (result.kind === "fetched") {
      this.#devices = result.objects;
      this.#setState({ kind: "loaded" });
    } else {
      this.#setState({ kind: "failed", failure: result });
    }
    return result;
  }

  clear(): void {
    this.#currentLoad = undefined;
    this.#devices = [];
    this.#setState({ kind: "none" });
  }

  #setState(state: InventoryState): void {
    this.#state = state;
    this.#onStateChange(state);
  }
}
