import { describe, expect, test, vi } from "vitest";
import { showConnectionState } from "../../src/statusBar";
import { aConnection, aProfile, callAnswering, success } from "../support/ccuFakes";
import type { LoginResult } from "@vscode-homematic-yaml-programs/core";
import type { StatusBarItem } from "vscode";

vi.mock("vscode", () => import("../support/vscodeMock"));

function anItem(): Pick<StatusBarItem, "text" | "tooltip" | "command"> {
  return { text: "", tooltip: undefined, command: undefined };
}

describe("showConnectionState", () => {
  test("disconnected shows a disconnected CCU that connects on a click", () => {
    const item = anItem();

    showConnectionState(item, { kind: "disconnected" });

    expect(item).toStrictEqual({
      text: "$(debug-disconnect) CCU",
      tooltip: "Not connected to a CCU. Click to connect.",
      command: "homematicYamlPrograms.connect",
    });
  });

  test("connecting shows the profile with a spinner and does nothing on a click", () => {
    const item = anItem();

    showConnectionState(item, {
      kind: "connecting",
      profile: aProfile(),
      login: Promise.withResolvers<LoginResult>().promise,
    });

    expect(item).toStrictEqual({
      text: "$(sync~spin) Home",
      tooltip: "Connecting to https://ccu.local…",
      command: undefined,
    });
  });

  test("connected shows the profile and disconnects on a click", async () => {
    const { connection } = aConnection(callAnswering(success("abc")));
    await connection.connect(aProfile(), "secret");
    const item = anItem();

    showConnectionState(item, connection.state);

    expect(item).toStrictEqual({
      text: "$(plug) Home",
      tooltip: "Connected to https://ccu.local as Admin. Click to disconnect.",
      command: "homematicYamlPrograms.disconnect",
    });
  });
});
