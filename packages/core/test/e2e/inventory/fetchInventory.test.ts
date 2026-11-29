import { afterAll, assert, beforeAll, describe, expect, test, vi } from "vitest";
import { CcuSession } from "../../../src/ccu/ccuSession";
import { HttpJsonRpcClient } from "../../../src/ccu/httpJsonRpcClient";
import { NodeHttpTransport } from "../../../src/ccu/nodeHttpTransport";
import { fetchDatapoints, fetchDevices } from "../../../src/inventory/fetchInventory";
import { SystemScheduler } from "../../../src/systemScheduler";
import { TEST_CCU_HTTP_URL, testCcuCredentials } from "../../support/testCcu";

describe("fetching the inventory", () => {
  let session: CcuSession;

  async function testSwitch() {
    const result = await fetchDevices(session);
    assert(result.kind === "fetched");
    const device = result.objects.find((candidate) => candidate.name === "Test switch");
    assert(device !== undefined);
    return device;
  }

  beforeAll(async () => {
    const transport = new NodeHttpTransport({ url: TEST_CCU_HTTP_URL, acceptsSelfSignedCertificate: false });
    const login = await CcuSession.logIn(new HttpJsonRpcClient(transport), testCcuCredentials(), {
      scheduler: new SystemScheduler(),
      onLost: vi.fn(),
    });
    assert(login.kind === "loggedIn");
    ({ session } = login);
  });

  // A session left open would count against the CCU's limit until it times out.
  afterAll(async () => {
    await session.logOut();
  });

  test("the devices include the seeded ones with their channels", async () => {
    const result = await fetchDevices(session);

    assert(result.kind === "fetched");
    expect(result.objects.map((device) => device.name)).toStrictEqual(
      expect.arrayContaining(["Test timer", "Test switch", "Test dimmer", "Test transform"]),
    );
    expect(await testSwitch()).toMatchObject({
      address: "CUX2801001",
      interfaceName: "CUxD",
      channels: expect.arrayContaining([
        expect.objectContaining({ name: "Test switch:1", address: "CUX2801001:1" }),
      ]) as unknown,
    });
  });

  test("the datapoints of several channels are fetched by channel", async () => {
    const { channels } = await testSwitch();
    const [first, second] = channels.map((channel) => channel.id);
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
