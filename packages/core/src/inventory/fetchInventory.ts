import { datapointsScript, deviceIdsScript, devicesScript } from "./inventoryScripts";
import { parseDatapoints, parseDeviceIds, parseDevices } from "./regaInventoryWire";
import type { ScriptResult } from "../ccu/ccuSession";
import type { Datapoint, Device, InventoryResult } from "./inventory";

/** How many devices one script reads; ReGa runs nothing else while a script runs. */
export const DEVICES_PER_SCRIPT = 50;

/** How many channels' datapoints one script reads. */
export const CHANNELS_PER_SCRIPT = 50;

/** Runs HM Scripts on a CCU. */
export interface ScriptRunner {
  runScript(script: string): Promise<ScriptResult>;
}

/**
 * Reads every device with its channels and their datapoints, {@link DEVICES_PER_SCRIPT} devices and then
 * {@link CHANNELS_PER_SCRIPT} channels at a time.
 */
export async function fetchDevices(runner: ScriptRunner): Promise<InventoryResult<readonly Device[]>> {
  const fetchedIds = await readWithScript(runner, deviceIdsScript(), parseDeviceIds);
  if (fetchedIds.kind !== "fetched") {
    return fetchedIds;
  }
  const listed = await readInChunks(fetchedIds.objects, DEVICES_PER_SCRIPT, (chunk) =>
    readWithScript(runner, devicesScript(chunk), parseDevices),
  );
  if (listed.kind !== "fetched") {
    return listed;
  }
  const channelIds = listed.objects.flatMap((device) => device.channels.map((channel) => channel.id));
  const fetched = await readInChunks(channelIds, CHANNELS_PER_SCRIPT, (chunk) => readDatapoints(runner, chunk));
  if (fetched.kind !== "fetched") {
    return fetched;
  }
  const datapoints = new Map(fetched.objects);
  return {
    kind: "fetched",
    objects: listed.objects.map((device) => ({
      ...device,
      // A channel deleted on the CCU since the devices were read has none.
      channels: device.channels.map((channel) => ({ ...channel, datapoints: datapoints.get(channel.id) ?? [] })),
    })),
  };
}

/** Reads the datapoints of the channels, each with its channel's ID. */
async function readDatapoints(
  runner: ScriptRunner,
  channelIds: readonly number[],
): Promise<InventoryResult<readonly (readonly [number, readonly Datapoint[]])[]>> {
  const result = await readWithScript(runner, datapointsScript(channelIds), (output) =>
    parseDatapoints(output, channelIds),
  );
  return result.kind === "fetched" ? { kind: "fetched", objects: [...result.objects] } : result;
}

/** Reads the objects of the IDs, `size` IDs at a time, one chunk after another, until one fails. */
async function readInChunks<T>(
  ids: readonly number[],
  size: number,
  read: (chunk: readonly number[]) => Promise<InventoryResult<readonly T[]>>,
): Promise<InventoryResult<readonly T[]>> {
  const objects: T[] = [];
  for (let start = 0; start < ids.length; start += size) {
    const result = await read(ids.slice(start, start + size));
    if (result.kind !== "fetched") {
      return result;
    }
    objects.push(...result.objects);
  }
  return { kind: "fetched", objects };
}

async function readWithScript<T>(
  runner: ScriptRunner,
  script: string,
  parse: (output: string) => InventoryResult<T>,
): Promise<InventoryResult<T>> {
  const result = await runner.runScript(script);
  return result.kind === "scriptRun" ? parse(result.output) : result;
}
