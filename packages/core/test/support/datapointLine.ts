type DatapointField = "channelId" | "id" | "valueType" | "subType" | "unit" | "minimum" | "maximum" | "valueList";

/** Returns a line of the datapoints script; `fields` replace those of channel 1's boolean `STATE`, with ID 10. */
export function datapointLine(fields: Partial<Record<DatapointField, string>> = {}): string {
  const { channelId = "1", id = "10", valueType = "2", subType = "0" } = fields;
  const { unit = "", minimum = "false", maximum = "true", valueList = "" } = fields;
  return [channelId, id, "STATE", valueType, "7", subType, unit, minimum, maximum, valueList].join("\t");
}
