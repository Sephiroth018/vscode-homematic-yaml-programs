import { request as httpRequest } from "node:http";
import { request as httpsRequest } from "node:https";
import type { RequestOptions } from "node:https";
import type { HttpPostResult, HttpTransport } from "./jsonRpcClient";

/** How long a request may take before the CCU counts as unreachable. */
const REQUEST_TIMEOUT_MS = 30_000;

// The OpenSSL error codes Node reports for a server certificate it doesn't trust.
const CERTIFICATE_ERROR_CODES = [
  "DEPTH_ZERO_SELF_SIGNED_CERT",
  "SELF_SIGNED_CERT_IN_CHAIN",
  "UNABLE_TO_VERIFY_LEAF_SIGNATURE",
  "UNABLE_TO_GET_ISSUER_CERT_LOCALLY",
  "CERT_HAS_EXPIRED",
  "CERT_NOT_YET_VALID",
  "ERR_TLS_CERT_ALTNAME_INVALID",
];

export interface CcuAddress {
  /** The CCU's URL, `http:` or `https:`, such as `https://192.168.1.10`. */
  readonly url: string;
  /** Whether a certificate the CCU signed itself is accepted, which also accepts any other. */
  readonly acceptsSelfSignedCertificate: boolean;
}

/** Returns a transport that sends requests to the CCU with Node's own HTTP client. */
export function createNodeHttpTransport(address: CcuAddress): HttpTransport {
  return {
    post(path, body) {
      const url = new URL(path, address.url);
      const request = url.protocol === "https:" ? httpsRequest : httpRequest;
      return new Promise<HttpPostResult>((resolve) => {
        const outgoing = request(url, requestOptionsFor(address), (response) => {
          const chunks: Buffer[] = [];
          response.on("data", (chunk: Buffer) => chunks.push(chunk));
          // A response that breaks off reports it here, not on the request.
          response.on("error", (error: NodeJS.ErrnoException) => {
            resolve(noResponseFor(error));
          });
          response.on("end", () => {
            resolve({
              kind: "response",
              status: response.statusCode ?? 0,
              body: Buffer.concat(chunks).toString("utf8"),
            });
          });
        });
        outgoing.on("timeout", () => outgoing.destroy(new Error(`no answer within ${REQUEST_TIMEOUT_MS} ms`)));
        outgoing.on("error", (error: NodeJS.ErrnoException) => {
          resolve(noResponseFor(error));
        });
        outgoing.end(body);
      });
    },
  };
}

export function requestOptionsFor(address: CcuAddress): RequestOptions {
  return {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    timeout: REQUEST_TIMEOUT_MS,
    rejectUnauthorized: !address.acceptsSelfSignedCertificate,
  };
}

export function noResponseFor(error: NodeJS.ErrnoException): HttpPostResult {
  return error.code !== undefined && CERTIFICATE_ERROR_CODES.includes(error.code)
    ? { kind: "certificateRejected", message: error.message }
    : { kind: "unreachable", message: error.message };
}
