import { vi } from "vitest";
import type { Datapoint, ScriptResult, ScriptRunner } from "@vscode-homematic-yaml-programs/core";
import type { Mock } from "vitest";

/** A mocked {@link ScriptRunner.runScript}, standing in for the CCU. */
export type RunScriptMock = Mock<ScriptRunner["runScript"]>;

export const UNREACHABLE = { kind: "unreachable", message: "refused" } as const;

/** The output of an inventory script that wrote the lines and ran to its end. */
export function scriptOutput(...lines: readonly string[]): string {
  return [...lines, "done"].map((line) => `${line}\r\n`).join("");
}

export function scriptRun(...lines: readonly string[]): ScriptResult {
  return { kind: "scriptRun", output: scriptOutput(...lines) };
}

/** The lines of the two scripts that load one device, `Test switch`, with its channel 12. */
export const DEVICE_ID_LINE = "11";
export const DEVICE_LINES = [
  "device\t11\tTest%20switch\tCUX2801001\tCUxD\tHM-LC-Sw1",
  "channel\t12\tTest%20switch:1\tCUX2801001:1\tSWITCH",
] as const;

export const DEVICE_ID_ANSWER = scriptRun(DEVICE_ID_LINE);
export const DEVICE_ANSWER = scriptRun(...DEVICE_LINES);

/** The line of the script that reads channel 12's one datapoint. */
export const DATAPOINT_LINE = "12\t13\tSTATE\t2\t7\t0\t\tfalse\ttrue\t";
export const DATAPOINT_ANSWER = scriptRun(DATAPOINT_LINE);

export const DATAPOINT: Datapoint = {
  id: 13,
  name: "STATE",
  valueType: "boolean",
  isAction: false,
  canRead: true,
  canWrite: true,
  sendsEvents: true,
};

/** Returns a runner that answers with `answers` in turn. */
export function runnerAnswering(...answers: readonly ScriptResult[]): { readonly runScript: RunScriptMock } {
  return {
    runScript: answers.reduce(
      (runScript, answer) => runScript.mockResolvedValueOnce(answer),
      vi.fn<ScriptRunner["runScript"]>(),
    ),
  };
}
