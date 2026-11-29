import { afterAll, assert, beforeAll, describe, expect, test } from "vitest";
import { fetchDatapoints, fetchDevices } from "../../../src/inventory/fetchInventory";
import { logInToTestCcu, TEST_CCU_HTTP_URL } from "../../support/testCcu";
import type { CcuSession } from "../../../src/ccu/ccuSession";
import type { Device } from "../../../src/inventory/inventory";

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
    expect(findTestSwitch(devices)).toMatchObject({
      address: "CUX2801001",
      interfaceName: "CUxD",
      channels: expect.arrayContaining([
        expect.objectContaining({ name: "Test switch:1", address: "CUX2801001:1" }),
      ]) as unknown,
    });
  });

  test("the datapoints of several channels are fetched by channel", async () => {
    const [first, second] = findTestSwitch(devices).channels.map((channel) => channel.id);
    assert(first !== undefined && second !== undefined);

    const result = await fetchDatapoints(session, [first, second]);

    assert(result.kind === "fetched");
    expect(result.objects.get(first)).toContainEqual(
      expect.objectContaining({
        name: "STATE",
        valueType: "boolean",
        canRead: true,
        canWrite: true,
        sendsEvents: true,
      }),
    );
    expect(result.objects.get(second)).not.toHaveLength(0);
  });
});
