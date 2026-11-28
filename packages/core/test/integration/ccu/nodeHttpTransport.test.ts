import { once } from "node:events";
import { createServer } from "node:http";
import { createServer as createHttpsServer } from "node:https";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { NodeHttpTransport } from "../../../src/ccu/nodeHttpTransport";
import { LOOPBACK_CERTIFICATE, LOOPBACK_KEY } from "../../support/loopbackCertificate";
import type { IncomingHttpHeaders, Server, ServerResponse } from "node:http";
import type { Server as HttpsServer } from "node:https";
import type { AddressInfo } from "node:net";

interface ReceivedRequest {
  readonly method: string | undefined;
  readonly url: string | undefined;
  readonly headers: IncomingHttpHeaders;
  readonly body: string;
}

// The transport's own boundary, so its tests talk to a real server on the loopback interface.
describe("NodeHttpTransport", () => {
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
    const transport = new NodeHttpTransport({ url: `http://127.0.0.1:${port}`, acceptsSelfSignedCertificate: false });

    const result = await transport.post("/api/homematic.cgi", "{}");

    expect(result).toStrictEqual({ kind: "response", status: 200, body: '{"answer":"ü"}' });
  });

  test("a post sends the body as JSON to the path", async () => {
    const transport = new NodeHttpTransport({ url: `http://127.0.0.1:${port}`, acceptsSelfSignedCertificate: false });

    await transport.post("/api/homematic.cgi", '{"method":"x"}');

    expect(
      received.map(({ method, url, headers, body }) => [method, url, headers["content-type"], body]),
    ).toStrictEqual([["POST", "/api/homematic.cgi", "application/json", '{"method":"x"}']]);
  });

  test("an https URL to a server without TLS returns unreachable", async () => {
    const transport = new NodeHttpTransport({ url: `https://127.0.0.1:${port}`, acceptsSelfSignedCertificate: true });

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
    const transport = new NodeHttpTransport({ url: `http://127.0.0.1:${port}`, acceptsSelfSignedCertificate: false });

    const result = await transport.post("/api/homematic.cgi", "{}");

    expect(result.kind).toBe("unreachable");
  });

  test("a response that takes too long returns unreachable with the time limit", async () => {
    // AbortSignal.timeout stands in for the clock, which the test runs out by aborting.
    const deadline = new AbortController();
    vi.spyOn(AbortSignal, "timeout").mockReturnValue(deadline.signal);
    server.removeAllListeners("request");
    server.on("request", (_request, response: ServerResponse) => {
      response.writeHead(200).write("{", () => {
        deadline.abort();
      });
    });
    const transport = new NodeHttpTransport({ url: `http://127.0.0.1:${port}`, acceptsSelfSignedCertificate: false });

    const result = await transport.post("/api/homematic.cgi", "{}");

    expect(result).toStrictEqual({ kind: "unreachable", message: "no answer within 30000 ms" });
  });

  test("a port nobody listens on returns unreachable", async () => {
    const transport = new NodeHttpTransport({ url: `http://127.0.0.1:${port}`, acceptsSelfSignedCertificate: false });
    server.close();
    await once(server, "close");
    server.listen(0, "127.0.0.1");
    await once(server, "listening");

    const result = await transport.post("/api/homematic.cgi", "{}");

    expect(result.kind).toBe("unreachable");
  });

  describe("over TLS with a self-signed certificate", () => {
    let tlsServer: HttpsServer;
    let tlsUrl: string;

    beforeEach(async () => {
      tlsServer = createHttpsServer({ cert: LOOPBACK_CERTIFICATE, key: LOOPBACK_KEY }, (_request, response) => {
        response.end("{}");
      });
      tlsServer.listen(0, "127.0.0.1");
      await once(tlsServer, "listening");
      const { port: tlsPort } = tlsServer.address() as AddressInfo; // As above: a TCP port has an AddressInfo.
      tlsUrl = `https://127.0.0.1:${tlsPort}`;
    });

    afterEach(async () => {
      tlsServer.close();
      await once(tlsServer, "close");
    });

    test("a post returns certificate rejected", async () => {
      const transport = new NodeHttpTransport({ url: tlsUrl, acceptsSelfSignedCertificate: false });

      const result = await transport.post("/api/homematic.cgi", "{}");

      expect(result.kind).toBe("certificateRejected");
    });

    test("a post that accepts it returns the response", async () => {
      const transport = new NodeHttpTransport({ url: tlsUrl, acceptsSelfSignedCertificate: true });

      const result = await transport.post("/api/homematic.cgi", "{}");

      expect(result).toStrictEqual({ kind: "response", status: 200, body: "{}" });
    });
  });
});
