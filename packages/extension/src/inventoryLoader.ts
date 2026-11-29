import { fetchDatapoints, fetchDevices } from "@vscode-homematic-yaml-programs/core";
import type {
  Datapoint,
  Device,
  InventoryResult,
  JsonRpcCallFailure,
  ScriptRunner,
} from "@vscode-homematic-yaml-programs/core";

export type InventoryState =
  | { readonly kind: "none" }
  | { readonly kind: "loading" }
  | { readonly kind: "loaded"; readonly devices: readonly Device[] }
  | { readonly kind: "failed"; readonly failure: JsonRpcCallFailure };

/** A fetch's result, or that a clear or a newer load made it obsolete while it was under way. */
type FetchResult<T> = InventoryResult<T> | { readonly kind: "discarded" };

/** What belongs to one load, all of it dropped by a clear or a newer load. */
interface Load {
  readonly runner: ScriptRunner;
  /** The datapoints fetched or being fetched, by channel ID. */
  readonly datapoints: Map<number, Promise<FetchResult<readonly Datapoint[]>>>;
}

/** The connected CCU's inventory: its devices, and the datapoints of the channels asked for so far. */
export class InventoryLoader {
  readonly #onStateChange: (state: InventoryState) => void;
  #state: InventoryState = { kind: "none" };
  #load: Load | undefined;

  constructor(onStateChange: (state: InventoryState) => void) {
    this.#onStateChange = onStateChange;
  }

  get state(): InventoryState {
    return this.#state;
  }

  /** Loads the devices anew through the runner. */
  async load(runner: ScriptRunner): Promise<FetchResult<readonly Device[]>> {
    const load: Load = { runner, datapoints: new Map() };
    this.#load = load;
    this.#setState({ kind: "loading" });
    const result = await fetchDevices(runner);
    if (this.#load !== load) {
      return { kind: "discarded" };
    }
    this.#setState(
      result.kind === "fetched" ? { kind: "loaded", devices: result.objects } : { kind: "failed", failure: result },
    );
    return result;
  }

  clear(): void {
    this.#load = undefined;
    this.#setState({ kind: "none" });
  }

  /** Returns the channel's datapoints, fetching them unless they're kept already. A failed fetch isn't kept. */
  async loadDatapoints(channelId: number): Promise<FetchResult<readonly Datapoint[]>> {
    const load = this.#load;
    if (load === undefined) {
      return { kind: "discarded" };
    }
    let datapoints = load.datapoints.get(channelId);
    if (datapoints === undefined) {
      datapoints = this.#fetchDatapointsOf(load, channelId);
      load.datapoints.set(channelId, datapoints);
    }
    return datapoints;
  }

  async #fetchDatapointsOf(load: Load, channelId: number): Promise<FetchResult<readonly Datapoint[]>> {
    const result = await fetchDatapoints(load.runner, [channelId]);
    if (this.#load !== load) {
      return { kind: "discarded" };
    }
    if (result.kind !== "fetched") {
      load.datapoints.delete(channelId);
      return result;
    }
    // A channel deleted on the CCU since the devices were loaded has none.
    return { kind: "fetched", objects: result.objects.get(channelId) ?? [] };
  }

  #setState(state: InventoryState): void {
    this.#state = state;
    this.#onStateChange(state);
  }
}
