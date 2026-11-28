import { describe, expect, test, vi } from "vitest";
import { createJsonRpcClient } from "../../src/ccu/jsonRpcClient";
import { errorAnswer, resultAnswer } from "../support/jsonRpcAnswers";
import type { HttpPostResult, HttpTransport } from "../../src/ccu/jsonRpcClient";

function transportAnswering(answer: HttpPostResult): HttpTransport {
  return { post: vi.fn<HttpTransport["post"]>().mockResolvedValue(answer) };
}

describe("createJsonRpcClient", () => {
  test("a call posts the request to the JSON-RPC API", async () => {
    const post = vi.fn<HttpTransport["post"]>().mockResolvedValue(resultAnswer(true));

    await createJsonRpcClient({ post }).call("Session.renew", { id: "abc" });

    expect(post).toHaveBeenCalledWith(
      "/api/homematic.cgi",
      '{"version":"1.1","method":"Session.renew","params":{"id":"abc"}}',
    );
  });

  test("a response with a result returns success with the result", async () => {
    const client = createJsonRpcClient(transportAnswering(resultAnswer("abc")));

    expect(await client.call("Session.login", {})).toStrictEqual({ kind: "success", result: "abc" });
  });

  test("a response with an error returns its code and message", async () => {
    const client = createJsonRpcClient(transportAnswering(errorAnswer(501, "denied")));

    expect(await client.call("Session.login", {})).toStrictEqual({ kind: "rpcError", code: 501, message: "denied" });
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
