import { isJsonRpcResponse, JSON_RPC_PATH, jsonRpcRequestBody } from "./jsonRpcWire";

/** Sends HTTP POST requests to one CCU. */
export interface HttpTransport {
  /** Posts a JSON body to a path of the CCU's URL. */
  post(path: string, body: string): Promise<HttpPostResult>;
}

export type HttpPostResult = { readonly kind: "response"; readonly status: number; readonly body: string } | NoResponse;

/** Why a request got no HTTP response. */
export type NoResponse =
  | { readonly kind: "unreachable"; readonly message: string }
  | { readonly kind: "certificateRejected"; readonly message: string };

/** Why a JSON-RPC call failed. */
export type JsonRpcCallFailure =
  | NoResponse
  /** The CCU returned an error in place of a result. */
  | { readonly kind: "rpcError"; readonly code: number; readonly message: string }
  | { readonly kind: "invalidResponse"; readonly message: string };

export type JsonRpcCallResult = { readonly kind: "success"; readonly result: unknown } | JsonRpcCallFailure;

/** Calls the methods of a CCU's JSON-RPC API. */
export interface JsonRpcClient {
  call(method: string, params: Readonly<Record<string, unknown>>): Promise<JsonRpcCallResult>;
}

/** Calls the CCU's JSON-RPC API over HTTP. */
export class HttpJsonRpcClient implements JsonRpcClient {
  readonly #transport: HttpTransport;

  constructor(transport: HttpTransport) {
    this.#transport = transport;
  }

  async call(method: string, params: Readonly<Record<string, unknown>>): Promise<JsonRpcCallResult> {
    const response = await this.#transport.post(JSON_RPC_PATH, jsonRpcRequestBody(method, params));
    switch (response.kind) {
      case "unreachable":
      case "certificateRejected":
        return response;
      case "response":
        return callResultOf(response.status, response.body);
    }
  }
}

function callResultOf(status: number, body: string): JsonRpcCallResult {
  // The CCU answers every call with 200, its errors included.
  if (status !== 200) {
    return { kind: "invalidResponse", message: `HTTP status ${status}` };
  }
  const parsed = parseJson(body);
  if (!isJsonRpcResponse(parsed)) {
    return { kind: "invalidResponse", message: "not a JSON-RPC response" };
  }
  return parsed.error === null
    ? { kind: "success", result: parsed.result }
    : { kind: "rpcError", code: parsed.error.code, message: parsed.error.message };
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    // Parsing a string throws nothing but the SyntaxError of malformed JSON.
    return undefined;
  }
}
