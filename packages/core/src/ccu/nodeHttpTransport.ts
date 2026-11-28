import { once } from "node:events";
import { request as httpRequest } from "node:http";
import { request as httpsRequest } from "node:https";
import { text } from "node:stream/consumers";
import type { IncomingMessage } from "node:http";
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

/** Sends requests to the CCU with Node's own HTTP client. */
export class NodeHttpTransport implements HttpTransport {
  readonly #address: CcuAddress;

  constructor(address: CcuAddress) {
    this.#address = address;
  }

  async post(path: string, body: string): Promise<HttpPostResult> {
    const url = new URL(path, this.#address.url);
    const send = url.protocol === "https:" ? httpsRequest : httpRequest;
    // Aborts the request, its response included, once the time is up.
    const deadline = AbortSignal.timeout(REQUEST_TIMEOUT_MS);
    const request = send(url, this.#requestOptions(deadline));
    request.end(body);
    try {
      // Until the response arrives, errors reject the wait for it; after that, they make reading it fail.
      // once types the event's arguments as any; "response" passes one IncomingMessage (ClientRequest's event).
      const [response] = (await once(request, "response")) as [IncomingMessage];
      return { kind: "response", status: response.statusCode ?? 0, body: await text(response) };
    } catch (error) {
      if (!(error instanceof Error)) {
        throw error;
      }
      // The error of an abort depends on how far the response got, so the deadline tells.
      return deadline.aborted
        ? { kind: "unreachable", message: `no answer within ${REQUEST_TIMEOUT_MS} ms` }
        : noResponseFor(error);
    }
  }

  #requestOptions(signal: AbortSignal): RequestOptions {
    return {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal,
      rejectUnauthorized: !this.#address.acceptsSelfSignedCertificate,
    };
  }
}

export function noResponseFor(error: NodeJS.ErrnoException): HttpPostResult {
  return error.code !== undefined && CERTIFICATE_ERROR_CODES.includes(error.code)
    ? { kind: "certificateRejected", message: error.message }
    : { kind: "unreachable", message: error.message };
}
