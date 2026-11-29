// The HM Scripts that read the inventory. Each writes one line per object, its fields separated by tabs and every text
// UriEncoded, and then a "done" line, as ReGa stops a script at its first failing call without an error.

/** Returns the script that writes the ID of every device. */
export function deviceIdsScript(): string {
  return `
string deviceId;
foreach (deviceId, dom.GetObject(ID_DEVICES).EnumUsedIDs()) {
  WriteLine(deviceId);
}
WriteLine("done");
`;
}

/** Returns the script that writes each of the devices, followed by its channels. */
export function devicesScript(deviceIds: readonly number[]): string {
  return `
string deviceId;
string channelId;
object device;
object channel;
foreach (deviceId, ${idList(deviceIds)}) {
  device = dom.GetObject(deviceId);
  Write("device\\t" # deviceId # "\\t" # device.Name().UriEncode() # "\\t" # device.Address().UriEncode() # "\\t");
  WriteLine(dom.GetObject(device.Interface()).Name().UriEncode() # "\\t" # device.HssType().UriEncode());
  foreach (channelId, device.Channels().EnumUsedIDs()) {
    channel = dom.GetObject(channelId);
    Write("channel\\t" # channelId # "\\t" # channel.Name().UriEncode() # "\\t");
    WriteLine(channel.Address().UriEncode() # "\\t" # channel.HssType().UriEncode());
  }
}
WriteLine("done");
`;
}

/** Returns the script that writes the datapoints of each of the channels. */
export function datapointsScript(channelIds: readonly number[]): string {
  return `
string channelId;
string datapointId;
object datapoint;
foreach (channelId, ${idList(channelIds)}) {
  foreach (datapointId, dom.GetObject(channelId).DPs().EnumUsedIDs()) {
    datapoint = dom.GetObject(datapointId);
    Write(channelId # "\\t" # datapointId # "\\t" # datapoint.HssType().UriEncode() # "\\t");
    WriteLine(datapoint.ValueType() # "\\t" # datapoint.Operations());
  }
}
WriteLine("done");
`;
}

/** Returns the IDs as an HM Script literal of a list, which `foreach` takes separated by tabs. */
function idList(ids: readonly number[]): string {
  return `"${ids.join("\\t")}"`;
}
