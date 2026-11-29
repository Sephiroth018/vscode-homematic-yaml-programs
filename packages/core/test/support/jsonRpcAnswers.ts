import type { HttpPostResult } from "../../src/ccu/httpJsonRpcClient";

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
