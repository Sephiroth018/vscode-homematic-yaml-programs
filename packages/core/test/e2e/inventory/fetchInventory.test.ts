import { afterAll, assert, beforeAll, describe, expect, test } from "vitest";
import { fetchDevices } from "../../../src/inventory/fetchInventory";
import { datapointsScript, devicesScript } from "../../../src/inventory/inventoryScripts";
import { parseDatapoints, parseDevices } from "../../../src/inventory/regaInventoryWire";
import { logInToTestCcu, TEST_CCU_HTTP_URL } from "../../support/testCcu";
import type { CcuSession } from "../../../src/ccu/ccuSession";
import type { Device } from "../../../src/inventory/inventory";

// An ID no object of the test CCU has.
const MISSING_ID = 999_999;

function findTestSwitch(devices: readonly Device[]): Device {
  const testSwitch = devices.find((device) => device.name === "Test switch");
  assert(testSwitch !== undefined);
  return testSwitch;
}

describe("fetching the inventory", () => {
  let session: CcuSession;
  let devices: readonly Device[];

  beforeAll(async () => {
    const login = await logInToTestCcu({ url: TEST_CCU_HTTP_URL, acceptsSelfSignedCertificate: false });
    assert(login.kind === "loggedIn");
    ({ session } = login);
    const result = await fetchDevices(session);
    assert(result.kind === "fetched");
    devices = result.objects;
  });

  // A session left open would count against the CCU's limit until it times out.
  afterAll(async () => {
    await session.logOut();
  });

  test("the devices include the seeded ones", () => {
    expect(devices.map((device) => device.name)).toStrictEqual(
      expect.arrayContaining(["Test timer", "Test switch", "Test dimmer", "Test transform"]),
    );
  });

  test("a device has its interface and channels", () => {
    const testSwitch = findTestSwitch(devices);

    expect(testSwitch).toMatchObject({ address: "CUX2801001", interfaceName: "CUxD" });
    expect(testSwitch.channels).toContainEqual(
      expect.objectContaining({ name: "Test switch:1", address: "CUX2801001:1" }),
    );
  });

  // The missing ID comes second, so a script that kept the previous object would write that one again.
  test("a device deleted since its ID was read is left out", async () => {
    const { id } = findTestSwitch(devices);

    const run = await session.runScript(devicesScript([id, MISSING_ID]));

    assert(run.kind === "scriptRun");
    expect(parseDevices(run.output)).toMatchObject({ kind: "fetched", objects: [{ id }] });
  });

  test("a channel deleted since its ID was read has no datapoints", async () => {
    const [channel] = findTestSwitch(devices).channels;
    assert(channel !== undefined);

    const run = await session.runScript(datapointsScript([channel.id, MISSING_ID]));

    assert(run.kind === "scriptRun");
    const result = parseDatapoints(run.output, [channel.id, MISSING_ID]);
    assert(result.kind === "fetched");
    expect(result.objects.get(MISSING_ID)).toStrictEqual([]);
  });

  test("a channel has its datapoints", () => {
    const [first, second] = findTestSwitch(devices).channels;

    expect(first?.datapoints).toContainEqual(
      expect.objectContaining({
        name: "STATE",
        valueType: "boolean",
        canRead: true,
        canWrite: true,
        sendsEvents: true,
      }),
    );
    expect(second?.datapoints).not.toHaveLength(0);
  });

  test("a datapoint has its range and unit, and an action is marked", () => {
    const datapoints = devices
      .filter((device) => device.name === "Test dimmer")
      .flatMap((device) => device.channels)
      .flatMap((channel) => channel.datapoints);

    expect(datapoints).toContainEqual(
      expect.objectContaining({ name: "LEVEL", unit: "100%", range: { minimum: 0, maximum: 1 }, isAction: false }),
    );
    expect(devices.flatMap((device) => device.channels).flatMap((channel) => channel.datapoints)).toContainEqual(
      expect.objectContaining({ name: "TOGGLE", isAction: true }),
    );
  });
});
