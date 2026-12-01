import { DONE_LINE } from "./inventoryScripts";
import type { Channel, Datapoint, Device, InventoryResult, ValueType } from "./inventory";

/** ReGa's value types (the `ivt` constants of HM Script) that the model tells apart. */
const VALUE_TYPES: ReadonlyMap<number, ValueType> = new Map([
  [2, "boolean"], // ivtBinary
  [3, "boolean"], // ivtToggle
  [4, "float"], // ivtFloat
  [5, "float"], // ivtRelScaling
  [6, "float"], // ivtScaling
  [8, "integer"], // ivtByte
  [9, "integer"], // ivtWord
  [16, "integer"], // ivtInteger
  [17, "integer"], // ivtDWord
  [20, "string"], // ivtString
]);

// The bits of a datapoint's Operations().
const READ_OPERATION = 1;
const WRITE_OPERATION = 2;
const EVENT_OPERATION = 4;

/** The ValueSubType() of an action (`istAction`). */
const ACTION_SUB_TYPE = 28;

/** A channel as the devices script writes it. */
type ListedChannel = Omit<Channel, "datapoints">;

/** A device as the devices script writes it. */
type ListedDevice = Omit<Device, "channels"> & { readonly channels: readonly ListedChannel[] };

/** Parses the output of the device IDs script. */
export function parseDeviceIds(output: string): InventoryResult<readonly number[]> {
  return parseLines(output, (lines) => {
    const ids = lines.map(([id, ...rest]) => (rest.length === 0 ? parseNumber(id) : undefined));
    return ids.every((id) => id !== undefined) ? ids : undefined;
  });
}

/** Parses the output of the devices script. */
export function parseDevices(output: string): InventoryResult<readonly ListedDevice[]> {
  return parseLines(output, (lines) => {
    const devices: (ListedDevice & { readonly channels: ListedChannel[] })[] = [];
    for (const [kind, idField, name, address, ...rest] of lines) {
      const id = parseNumber(idField);
      if (id === undefined || name === undefined || address === undefined) return undefined;
      if (kind === "device") {
        const [interfaceName, type, ...excess] = rest;
        if (interfaceName === undefined || type === undefined || excess.length > 0) return undefined;
        devices.push({ id, name, address, interfaceName, type, channels: [] });
      } else if (kind === "channel") {
        const [type, ...excess] = rest;
        const device = devices.at(-1);
        if (device === undefined || type === undefined || excess.length > 0) return undefined;
        device.channels.push({ id, name, address, type });
      } else {
        return undefined;
      }
    }
    return devices;
  });
}

/**
 * Parses the output of the datapoints script for the channels, each of which is in the result; one deleted on the CCU
 * since the devices were read has none.
 */
export function parseDatapoints(
  output: string,
  channelIds: readonly number[],
): InventoryResult<ReadonlyMap<number, readonly Datapoint[]>> {
  return parseLines(output, (lines) => {
    const datapoints = new Map(channelIds.map((channelId): [number, Datapoint[]] => [channelId, []]));
    for (const [channelIdField, ...fields] of lines) {
      const channelId = parseNumber(channelIdField);
      const channelDatapoints = channelId === undefined ? undefined : datapoints.get(channelId);
      const datapoint = parseDatapoint(fields);
      if (channelDatapoints === undefined || datapoint === undefined) {
        return undefined;
      }
      channelDatapoints.push(datapoint);
    }
    return datapoints;
  });
}

/** Parses the fields of a datapoint's line that follow its channel's ID. */
function parseDatapoint(fields: readonly string[]): Datapoint | undefined {
  const [idField, name, valueTypeField, operationsField, subTypeField, unit, minimum, maximum, valueList, ...excess] =
    fields;
  const id = parseNumber(idField);
  const valueTypeNumber = parseNumber(valueTypeField);
  const operations = parseNumber(operationsField);
  const subType = parseNumber(subTypeField);
  if (
    id === undefined ||
    name === undefined ||
    valueTypeNumber === undefined ||
    operations === undefined ||
    subType === undefined ||
    unit === undefined ||
    minimum === undefined ||
    maximum === undefined ||
    valueList === undefined ||
    excess.length > 0
  ) {
    return undefined;
  }
  const valueType = VALUE_TYPES.get(valueTypeNumber) ?? "other";
  const range = parseRange(valueType, minimum, maximum);
  return {
    id,
    name,
    valueType,
    ...(unit === "" ? {} : { unit }),
    ...(range === undefined ? {} : { range }),
    // Separated as a system variable's list is; no datapoint of the test CCU has one to verify that with.
    ...(valueList === "" ? {} : { valueList: valueList.split(";") }),
    isAction: subType === ACTION_SUB_TYPE,
    canRead: (operations & READ_OPERATION) !== 0,
    canWrite: (operations & WRITE_OPERATION) !== 0,
    sendsEvents: (operations & EVENT_OPERATION) !== 0,
  };
}

/** Returns the range of a number's ValueMin() and ValueMax(); other types write `false` and `true`, or nothing. */
function parseRange(valueType: ValueType, minimumField: string, maximumField: string): Datapoint["range"] {
  if (valueType !== "integer" && valueType !== "float") {
    return undefined;
  }
  const minimum = parseDecimal(minimumField);
  const maximum = parseDecimal(maximumField);
  return minimum === undefined || maximum === undefined ? undefined : { minimum, maximum };
}

/**
 * Splits a script's output into the decoded fields of its lines and parses them. The output is invalid without its last
 * line, {@link DONE_LINE}, or when the lines don't parse.
 */
function parseLines<T>(
  output: string,
  parse: (lines: readonly (readonly string[])[]) => T | undefined,
): InventoryResult<T> {
  // WriteLine ends every line with \r\n, so the text after the last one is empty.
  const lines = output.split("\r\n");
  if (lines.pop() !== "" || lines.pop() !== DONE_LINE) {
    return { kind: "invalidResponse", message: "the script stopped before it was done" };
  }
  // Split before decoding: an encoded tab belongs to its field.
  const objects = parse(lines.map((line) => line.split("\t").map(decodeText)));
  return objects === undefined
    ? { kind: "invalidResponse", message: "the script wrote a malformed line" }
    : { kind: "fetched", objects };
}

function parseNumber(field: string | undefined): number | undefined {
  return field !== undefined && /^\d+$/.test(field) ? Number(field) : undefined;
}

/** Parses a number that may be negative or have decimals, such as `-99999.000000`. */
function parseDecimal(field: string): number | undefined {
  return /^-?\d+(\.\d+)?$/.test(field) ? Number(field) : undefined;
}

/**
 * Decodes a text that HM Script's `UriEncode` encoded. It percent-encodes ISO-8859-1 bytes, so `decodeURIComponent`,
 * which expects UTF-8, can't decode it.
 */
function decodeText(field: string): string {
  // The code points of ISO-8859-1 are its bytes.
  return field.replace(/%([0-9A-F]{2})/g, (_, byte: string) => String.fromCharCode(Number.parseInt(byte, 16)));
}
