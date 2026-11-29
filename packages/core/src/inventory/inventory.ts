import type { JsonRpcCallFailure } from "../ccu/httpJsonRpcClient";

export interface Device {
  /** The ID of the device's object on the CCU, as the other objects' IDs are. */
  readonly id: number;
  readonly name: string;
  readonly address: string;
  /** The name of the interface the device is connected through, such as `CUxD`. */
  readonly interfaceName: string;
  readonly type: string;
  readonly channels: readonly Channel[];
}

export interface Channel {
  readonly id: number;
  readonly name: string;
  readonly address: string;
  readonly type: string;
}

/** The type of a value; `other` is any the CCU has besides these, such as a date or a bit mask. */
export type ValueType = "boolean" | "integer" | "float" | "string" | "other";

export interface Datapoint {
  readonly id: number;
  /** The datapoint's name within its channel, such as `LEVEL`. */
  readonly name: string;
  readonly valueType: ValueType;
  readonly canRead: boolean;
  readonly canWrite: boolean;
  readonly sendsEvents: boolean;
}

/** Objects read from the CCU, or why they couldn't be. */
export type InventoryResult<T> = { readonly kind: "fetched"; readonly objects: T } | JsonRpcCallFailure;
