import { vi } from "vitest";
import { Connection } from "../../src/connection";
import type { JsonRpcCallResult, JsonRpcClient, Scheduler } from "@vscode-homematic-yaml-programs/core";
import type { Mock } from "vitest";
import type { ConnectionDependencies } from "../../src/connection";
import type { Profile } from "../../src/profiles";

/** A mocked {@link JsonRpcClient.call}, standing in for the CCU. */
export type CallMock = Mock<JsonRpcClient["call"]>;

export function aProfile(overrides: Partial<Profile> = {}): Profile {
  return {
    name: "Home",
    url: "https://ccu.local",
    username: "Admin",
    acceptsSelfSignedCertificate: false,
    ...overrides,
  };
}

export function success(result: unknown): JsonRpcCallResult {
  return { kind: "success", result };
}

export function rpcError(code: number, message: string): JsonRpcCallResult {
  return { kind: "rpcError", code, message };
}

/** Returns a call that answers with `answers` in turn, then with success. */
export function callAnswering(...answers: readonly JsonRpcCallResult[]): CallMock {
  return answers.reduce(
    (call, answer) => call.mockResolvedValueOnce(answer),
    vi.fn<JsonRpcClient["call"]>().mockResolvedValue(success(true)),
  );
}

/** Returns the JSON-RPC methods called, in order. */
export function methodsCalled(call: CallMock): readonly string[] {
  return call.mock.calls.map(([method]) => method);
}

/** A scheduler that never calls back, for tests that don't renew. */
function idleScheduler(): Scheduler {
  return { repeat: vi.fn(() => vi.fn()) };
}

/** Returns a connection whose CCU answers through `call`, with mocked state and session-lost callbacks. */
export function aConnection(
  call: CallMock,
  overrides: Partial<ConnectionDependencies> = {},
): { readonly connection: Connection; readonly dependencies: ConnectionDependencies } {
  const dependencies: ConnectionDependencies = {
    createClient: () => ({ call }),
    scheduler: idleScheduler(),
    onStateChange: vi.fn(),
    onSessionLost: vi.fn(),
    ...overrides,
  };
  return { connection: new Connection(dependencies), dependencies };
}
