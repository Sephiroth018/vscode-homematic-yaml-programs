import { vi } from "vitest";
import { Connection } from "../../src/connection";
import type { HttpPostResult, HttpTransport, Scheduler } from "@vscode-homematic-yaml-programs/core";
import type { ConnectionDependencies } from "../../src/connection";
import type { Profile } from "../../src/profiles";

export function aProfile(overrides: Partial<Profile> = {}): Profile {
  return {
    name: "Home",
    url: "https://ccu.local",
    username: "Admin",
    acceptsSelfSignedCertificate: false,
    ...overrides,
  };
}

/** The CCU's answer to a call that succeeded with `result`. */
export function resultAnswer(result: unknown): HttpPostResult {
  return { kind: "response", status: 200, body: JSON.stringify({ version: "1.1", result, error: null }) };
}

/** The CCU's answer to a call that failed with a JSON-RPC error. */
export function errorAnswer(code: number, message: string): HttpPostResult {
  return {
    kind: "response",
    status: 200,
    body: JSON.stringify({ version: "1.1", result: null, error: { name: "JSONRPCError", code, message } }),
  };
}

/** A scheduler that never calls back, for tests that don't renew. */
export function idleScheduler(): Scheduler {
  return { repeat: vi.fn(() => vi.fn()) };
}

export type PostMock = ReturnType<typeof vi.fn<HttpTransport["post"]>>;

/** Returns a connection whose CCU answers through `post`, with mocked state and session-lost callbacks. */
export function aConnection(
  post: PostMock,
  overrides: Partial<ConnectionDependencies> = {},
): { readonly connection: Connection; readonly dependencies: ConnectionDependencies } {
  const dependencies: ConnectionDependencies = {
    createTransport: () => ({ post }),
    scheduler: idleScheduler(),
    onStateChange: vi.fn(),
    onSessionLost: vi.fn(),
    ...overrides,
  };
  return { connection: new Connection(dependencies), dependencies };
}
