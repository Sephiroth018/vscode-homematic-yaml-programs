import { describe, expect, test } from "vitest";
import { datapointsScript, devicesScript } from "../../../src/inventory/inventoryScripts";

// That the scripts run is for the end-to-end tests; only the CCU can tell.
describe("devicesScript", () => {
  test("the IDs are a list separated by tabs", () => {
    expect(devicesScript([1, 2])).toContain('foreach (deviceId, "1\\t2")');
  });
});

describe("datapointsScript", () => {
  test("the channel IDs are a list separated by tabs", () => {
    expect(datapointsScript([3, 4])).toContain('foreach (channelId, "3\\t4")');
  });
});
