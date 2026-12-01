import { assert, describe, expect, test } from "vitest";
import { parseDatapoints, parseDeviceIds, parseDevices } from "../../../src/inventory/regaInventoryWire";
import { scriptOutput } from "../../support/scriptOutput";

const STOPPED = { kind: "invalidResponse", message: "the script stopped before it was done" };
const MALFORMED = { kind: "invalidResponse", message: "the script wrote a malformed line" };

describe("parseDeviceIds", () => {
  test("a line per ID returns the IDs", () => {
    const result = parseDeviceIds(scriptOutput("1755", "1260"));

    expect(result).toStrictEqual({ kind: "fetched", objects: [1755, 1260] });
  });

  test.each([
    ["no output", ""],
    ["no done line", "1755\r\n"],
    ["a done line cut off", "1755\r\ndone"],
    ["text after the done line", "done\r\nnull\r\n"],
  ])("%s returns that the script stopped", (_scenario, output) => {
    expect(parseDeviceIds(output)).toStrictEqual(STOPPED);
  });

  test.each(["null", "", "1755\t1260"])("the line %j returns that it is malformed", (line) => {
    expect(parseDeviceIds(scriptOutput(line))).toStrictEqual(MALFORMED);
  });
});

describe("parseDevices", () => {
  test("device and channel lines return the devices with their channels", () => {
    const output = scriptOutput(
      "device\t1\tTimer\tCUX1\tCUxD\tHM%2DTimer",
      "channel\t2\tTimer%3A1\tCUX1%3A1\tSWITCH",
      "device\t3\tSwitch\tCUX2\tCUxD\tHM%2DSwitch",
    );

    const result = parseDevices(output);

    expect(result).toStrictEqual({
      kind: "fetched",
      objects: [
        {
          id: 1,
          name: "Timer",
          address: "CUX1",
          interfaceName: "CUxD",
          type: "HM-Timer",
          channels: [{ id: 2, name: "Timer:1", address: "CUX1:1", type: "SWITCH" }],
        },
        { id: 3, name: "Switch", address: "CUX2", interfaceName: "CUxD", type: "HM-Switch", channels: [] },
      ],
    });
  });

  test("encoded bytes are decoded as ISO-8859-1", () => {
    const result = parseDevices(scriptOutput("device\t1\tB%FCro%09%25%80\tA\tCUxD\tT"));

    expect(result).toMatchObject({ objects: [{ name: "Büro\t%\u0080" }] });
  });

  test.each([
    ["an unknown kind", "room\t1\tName\tAddress\tType"],
    ["no ID", "device\t\tName\tAddress\tCUxD\tType"],
    ["a device field missing", "device\t1\tName\tAddress\tCUxD"],
    ["a device field too many", "device\t1\tName\tAddress\tCUxD\tType\tmore"],
    ["a channel without a device", "channel\t2\tName\tAddress\tType"],
    ["a failed call's text", "null"],
  ])("a line with %s returns that it is malformed", (_scenario, line) => {
    expect(parseDevices(scriptOutput(line))).toStrictEqual(MALFORMED);
  });

  test.each([
    ["a channel field missing", "channel\t2\tName\tAddress"],
    ["a channel field too many", "channel\t2\tName\tAddress\tType\tmore"],
  ])("a device's line with %s returns that it is malformed", (_scenario, line) => {
    const output = scriptOutput("device\t1\tName\tAddress\tCUxD\tType", line);

    expect(parseDevices(output)).toStrictEqual(MALFORMED);
  });
});

/** Returns a datapoint's line of channel 1; `fields` replace those of a boolean `STATE`. */
function datapointLine(
  fields: Partial<Record<"valueType" | "subType" | "unit" | "minimum" | "maximum" | "valueList", string>> = {},
): string {
  const { valueType = "2", subType = "0", unit = "", minimum = "false", maximum = "true", valueList = "" } = fields;
  return ["1", "10", "STATE", valueType, "7", subType, unit, minimum, maximum, valueList].join("\t");
}

/** Returns channel 1's one datapoint of the line. */
function parsedDatapoint(line: string): object {
  const result = parseDatapoints(scriptOutput(line), [1]);
  assert(result.kind === "fetched");
  const [datapoint] = result.objects.get(1) ?? [];
  assert(datapoint !== undefined);
  return datapoint;
}

describe("parseDatapoints", () => {
  test("datapoint lines return the datapoints of each channel", () => {
    const output = scriptOutput("1\t10\tCMD%5FEXEC\t20\t2\t0\t\t\t\t", "1\t11\tSTATE\t2\t7\t0\t\tfalse\ttrue\t");

    const result = parseDatapoints(output, [1, 2]);

    const datapoint = { isAction: false, canWrite: true };
    expect(result).toStrictEqual({
      kind: "fetched",
      objects: new Map([
        [
          1,
          [
            { ...datapoint, id: 10, name: "CMD_EXEC", valueType: "string", canRead: false, sendsEvents: false },
            { ...datapoint, id: 11, name: "STATE", valueType: "boolean", canRead: true, sendsEvents: true },
          ],
        ],
        [2, []],
      ]),
    });
  });

  test("a unit is decoded", () => {
    expect(parsedDatapoint(datapointLine({ unit: "100%25" }))).toMatchObject({ unit: "100%" });
  });

  test.each([
    ["6", "0.000000", "1.000000", { minimum: 0, maximum: 1 }],
    ["4", "-99999.000000", "99999.000000", { minimum: -99_999, maximum: 99_999 }],
    ["16", "-100", "100", { minimum: -100, maximum: 100 }],
  ])("a number of type %s from %s to %s has that range", (valueType, minimum, maximum, range) => {
    expect(parsedDatapoint(datapointLine({ valueType, minimum, maximum }))).toMatchObject({ range });
  });

  test.each([
    ["a boolean's false and true", { valueType: "2", minimum: "false", maximum: "true" }],
    ["a string's empty ones", { valueType: "20", minimum: "", maximum: "" }],
    ["a number without a minimum", { valueType: "4", minimum: "", maximum: "1" }],
    ["a number without a maximum", { valueType: "4", minimum: "0", maximum: "" }],
  ])("%s give no range", (_scenario, fields) => {
    expect(parsedDatapoint(datapointLine(fields))).not.toHaveProperty("range");
  });

  test("a value list is split at semicolons, after it is decoded", () => {
    const line = datapointLine({ valueList: "absent%3Bpresent%3B%3Basleep" });

    expect(parsedDatapoint(line)).toMatchObject({ valueList: ["absent", "present", "", "asleep"] });
  });

  test("the value subtype 28 is an action", () => {
    expect(parsedDatapoint(datapointLine({ subType: "28" }))).toMatchObject({ isAction: true });
  });

  test.each([
    [2, "boolean"],
    [3, "boolean"],
    [4, "float"],
    [5, "float"],
    [6, "float"],
    [8, "integer"],
    [9, "integer"],
    [16, "integer"],
    [17, "integer"],
    [20, "string"],
    [11, "other"],
  ])("the value type %i is %s", (number, valueType) => {
    expect(parsedDatapoint(datapointLine({ valueType: String(number) }))).toMatchObject({ valueType });
  });

  test.each([
    ["a channel not asked for", "2\t10\tSTATE\t2\t7\t0\t\t\t\t"],
    ["no ID", "1\t\tSTATE\t2\t7\t0\t\t\t\t"],
    ["a value type that is no number", "1\t10\tSTATE\tx\t7\t0\t\t\t\t"],
    ["a value subtype that is no number", "1\t10\tSTATE\t2\t7\tx\t\t\t\t"],
    ["a field missing", "1\t10\tSTATE\t2\t7\t0\t\t\t"],
    ["a field too many", "1\t10\tSTATE\t2\t7\t0\t\t\t\t\tmore"],
    ["a failed call's text", "null"],
  ])("a line with %s returns that it is malformed", (_scenario, line) => {
    expect(parseDatapoints(scriptOutput(line), [1])).toStrictEqual(MALFORMED);
  });

  test("no done line returns that the script stopped", () => {
    expect(parseDatapoints(`${datapointLine()}\r\n`, [1])).toStrictEqual(STOPPED);
  });
});
