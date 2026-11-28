/** The path of the CCU's JSON-RPC API, relative to the CCU's URL. */
export const JSON_RPC_PATH = "/api/homematic.cgi";

/** An error the CCU's JSON-RPC API returns in place of a result. */
export interface JsonRpcError {
  readonly name: string;
  readonly code: number;
  readonly message: string;
}

/** A response of the CCU's JSON-RPC API; `error` is `null` when the call succeeded. */
export interface JsonRpcResponse {
  readonly result: unknown;
  readonly error: JsonRpcError | null;
}

/** Returns the body of a request to the CCU's JSON-RPC API. */
export function jsonRpcRequestBody(method: string, params: Readonly<Record<string, unknown>>): string {
  return JSON.stringify({ version: "1.1", method, params });
}

/** Returns the parameters that identify a session, which every call made in a session carries. */
export function sessionParams(sessionId: string): Readonly<Record<string, unknown>> {
  return { _session_id_: sessionId };
}

export function isJsonRpcResponse(value: unknown): value is JsonRpcResponse {
  return isRecord(value) && "result" in value && (value.error === null || isJsonRpcError(value.error));
}

function isJsonRpcError(value: unknown): value is JsonRpcError {
  return (
    isRecord(value) &&
    typeof value.name === "string" &&
    typeof value.code === "number" &&
    typeof value.message === "string"
  );
}

function isRecord(value: unknown): value is Readonly<Record<string, unknown>> {
  return typeof value === "object" && value !== null;
}
