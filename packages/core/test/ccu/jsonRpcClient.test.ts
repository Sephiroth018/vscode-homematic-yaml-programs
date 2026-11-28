import { describe, expect, test, vi } from "vitest";
import { createJsonRpcClient } from "../../src/ccu/jsonRpcClient";
import type { HttpPostResult, HttpTransport } from "../../src/ccu/jsonRpcClient";

function transportAnswering(answer: HttpPostResult): HttpTransport {
  return { post: vi.fn<HttpTransport["post"]>().mockResolvedValue(answer) };
}

function responseWithBody(body: string): HttpPostResult {
  return { kind: "response", status: 200, body };
}

describe("createJsonRpcClient", () => {
  test("a call posts the request to the JSON-RPC API", async () => {
    const post = vi.fn<HttpTransport["post"]>().mockResolvedValue(responseWithBody('{"result":true,"error":null}'));

    await createJsonRpcClient({ post }).call("Session.renew", { id: "abc" });

    expect(post).toHaveBeenCalledWith(
      "/api/homematic.cgi",
      '{"version":"1.1","method":"Session.renew","params":{"id":"abc"}}',
    );
  });

  test("a response with a result returns success with the result", async () => {
    const client = createJsonRpcClient(transportAnswering(responseWithBody('{"result":"abc","error":null}')));

    expect(await client.call("Session.login", {})).toStrictEqual({ kind: "success", result: "abc" });
  });

  test("a response with an error returns the RPC error", async () => {
    const body = '{"result":null,"error":{"name":"JSONRPCError","code":501,"message":"denied"}}';
    const client = createJsonRpcClient(transportAnswering(responseWithBody(body)));

    expect(await client.call("Session.login", {})).toStrictEqual({
      kind: "rpcError",
      error: { name: "JSONRPCError", code: 501, message: "denied" },
    });
  });

  test.each([
    ["an HTTP status other than 200", { kind: "response", status: 500, body: "" }, "HTTP status 500"],
    ["malformed JSON", { kind: "response", status: 200, body: "<html>" }, "not a JSON-RPC response"],
    ["JSON that is no JSON-RPC response", { kind: "response", status: 200, body: "{}" }, "not a JSON-RPC response"],
  ] as const)("%s returns an invalid response", async (_scenario, answer, message) => {
    const client = createJsonRpcClient(transportAnswering(answer));

    expect(await client.call("Session.login", {})).toStrictEqual({ kind: "invalidResponse", message });
  });

  test.each([
    { kind: "unreachable", message: "connection refused" },
    { kind: "certificateRejected", message: "self-signed certificate" },
  ] as const)("a request without a response ($kind) returns why", async (answer) => {
    const client = createJsonRpcClient(transportAnswering(answer));

    expect(await client.call("Session.login", {})).toStrictEqual(answer);
  });
});
