// The HM Scripts that read the inventory. Each writes one line per object, its fields separated by tabs and every text
// UriEncoded, and then DONE_LINE, as ReGa stops a script at its first failing call without an error.

/** The last line of a script that ran to its end. */
export const DONE_LINE = "done";

/** Returns the script that writes the ID of every device. */
export function deviceIdsScript(): string {
  return inventoryScript(`
string deviceId;
foreach (deviceId, dom.GetObject(ID_DEVICES).EnumUsedIDs()) {
  WriteLine(deviceId);
}
`);
}

/**
 * Returns the script that writes each of the devices, followed by its channels. One deleted since its ID was read is left
 * out.
 */
export function devicesScript(deviceIds: readonly number[]): string {
  return inventoryScript(`
string deviceId;
string channelId;
object device;
object channel;
foreach (deviceId, ${idList(deviceIds)}) {
  device = dom.GetObject(deviceId);
  if (device) {
    Write("device\\t" # deviceId # "\\t" # device.Name().UriEncode() # "\\t" # device.Address().UriEncode() # "\\t");
    WriteLine(dom.GetObject(device.Interface()).Name().UriEncode() # "\\t" # device.HssType().UriEncode());
    foreach (channelId, device.Channels().EnumUsedIDs()) {
      channel = dom.GetObject(channelId);
      Write("channel\\t" # channelId # "\\t" # channel.Name().UriEncode() # "\\t");
      WriteLine(channel.Address().UriEncode() # "\\t" # channel.HssType().UriEncode());
    }
  }
}
`);
}

/**
 * Returns the script that writes the datapoints of each of the channels. A channel deleted since its ID was read gets
 * none.
 */
export function datapointsScript(channelIds: readonly number[]): string {
  return inventoryScript(`
string channelId;
string datapointId;
object channel;
object datapoint;
foreach (channelId, ${idList(channelIds)}) {
  channel = dom.GetObject(channelId);
  if (channel) {
    foreach (datapointId, channel.DPs().EnumUsedIDs()) {
      datapoint = dom.GetObject(datapointId);
      Write(channelId # "\\t" # datapointId # "\\t" # datapoint.HssType().UriEncode() # "\\t");
      Write(datapoint.ValueType() # "\\t" # datapoint.Operations() # "\\t" # datapoint.ValueSubType() # "\\t");
      Write(datapoint.ValueUnit().UriEncode() # "\\t" # datapoint.ValueMin() # "\\t" # datapoint.ValueMax() # "\\t");
      WriteLine(datapoint.ValueList().UriEncode());
    }
  }
}
`);
}

/** Returns the script of a body that writes the objects' lines. */
function inventoryScript(body: string): string {
  return `${body}WriteLine("${DONE_LINE}");\n`;
}

/** Returns the IDs as an HM Script literal of a list, which `foreach` takes separated by tabs. */
function idList(ids: readonly number[]): string {
  return `"${ids.join("\\t")}"`;
}
