import { once } from "node:events";
import { createServer } from "node:http";
import { afterEach, beforeEach, describe, expect, test } from "vitest";
import { createNodeHttpTransport, noResponseFor, requestOptionsFor } from "../../src/ccu/nodeHttpTransport";
import type { IncomingHttpHeaders, Server, ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";

interface ReceivedRequest {
  readonly method: string | undefined;
  readonly url: string | undefined;
  readonly headers: IncomingHttpHeaders;
  readonly body: string;
}

// The transport's own boundary, so its tests talk to a real server on the loopback interface.
describe("createNodeHttpTransport", () => {
  let server: Server;
  let received: ReceivedRequest[];
  let port: number;

  beforeEach(async () => {
    received = [];
    server = createServer((request, response) => {
      const chunks: Buffer[] = [];
      request.on("data", (chunk: Buffer) => chunks.push(chunk));
      request.on("end", () => {
        received.push({
          method: request.method,
          url: request.url,
          headers: request.headers,
          body: Buffer.concat(chunks).toString("utf8"),
        });
        response.writeHead(200, { "Content-Type": "application/json" }).end('{"answer":"ü"}');
      });
    });
    server.listen(0, "127.0.0.1");
    await once(server, "listening");
    ({ port } = server.address() as AddressInfo); // listen() on a TCP port always has an AddressInfo.
  });

  afterEach(async () => {
    server.close();
    await once(server, "close");
  });

  test("a post returns the server's status and body", async () => {
    const transport = createNodeHttpTransport({ url: `http://127.0.0.1:${port}`, acceptsSelfSignedCertificate: false });

    const result = await transport.post("/api/homematic.cgi", "{}");

    expect(result).toStrictEqual({ kind: "response", status: 200, body: '{"answer":"ü"}' });
  });

  test("a post sends the body as JSON to the path", async () => {
    const transport = createNodeHttpTransport({ url: `http://127.0.0.1:${port}`, acceptsSelfSignedCertificate: false });

    await transport.post("/api/homematic.cgi", '{"method":"x"}');

    expect(
      received.map(({ method, url, headers, body }) => [method, url, headers["content-type"], body]),
    ).toStrictEqual([["POST", "/api/homematic.cgi", "application/json", '{"method":"x"}']]);
  });

  test("an https URL to a server without TLS returns unreachable", async () => {
    const transport = createNodeHttpTransport({ url: `https://127.0.0.1:${port}`, acceptsSelfSignedCertificate: true });

    const result = await transport.post("/api/homematic.cgi", "{}");

    expect(result.kind).toBe("unreachable");
  });

  test("a response that breaks off returns unreachable", async () => {
    server.removeAllListeners("request");
    server.on("request", (_request, response: ServerResponse) => {
      response.writeHead(200, { "Content-Length": "100" }).write("{", () => {
        response.socket?.destroy();
      });
    });
    const transport = createNodeHttpTransport({ url: `http://127.0.0.1:${port}`, acceptsSelfSignedCertificate: false });

    const result = await transport.post("/api/homematic.cgi", "{}");

    expect(result.kind).toBe("unreachable");
  });

  test("a port nobody listens on returns unreachable", async () => {
    const transport = createNodeHttpTransport({ url: `http://127.0.0.1:${port}`, acceptsSelfSignedCertificate: false });
    server.close();
    await once(server, "close");
    server.listen(0, "127.0.0.1");
    await once(server, "listening");

    const result = await transport.post("/api/homematic.cgi", "{}");

    expect(result.kind).toBe("unreachable");
  });
});

describe("requestOptionsFor", () => {
  test.each([
    [true, false],
    [false, true],
  ])("accepting a self-signed certificate %s rejects unauthorized certificates %s", (accepts, rejects) => {
    const options = requestOptionsFor({ url: "https://ccu", acceptsSelfSignedCertificate: accepts });

    expect(options.rejectUnauthorized).toBe(rejects);
  });
});

describe("noResponseFor", () => {
  test.each(["DEPTH_ZERO_SELF_SIGNED_CERT", "CERT_HAS_EXPIRED", "ERR_TLS_CERT_ALTNAME_INVALID"])(
    "the certificate error %s returns certificate rejected",
    (code) => {
      const error = Object.assign(new Error("untrusted"), { code });

      expect(noResponseFor(error)).toStrictEqual({ kind: "certificateRejected", message: "untrusted" });
    },
  );

  test.each([
    ["ECONNREFUSED", Object.assign(new Error("refused"), { code: "ECONNREFUSED" })],
    ["no code", new Error("refused")],
  ])("an error with %s returns unreachable", (_scenario, error) => {
    expect(noResponseFor(error)).toStrictEqual({ kind: "unreachable", message: "refused" });
  });
});
