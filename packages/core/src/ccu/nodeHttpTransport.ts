import { once } from "node:events";
import { request as httpRequest } from "node:http";
import { request as httpsRequest } from "node:https";
import { text } from "node:stream/consumers";
import { classifyRequestError } from "./classifyRequestError";
import type { IncomingMessage } from "node:http";
import type { RequestOptions } from "node:https";
import type { HttpPostResult, HttpTransport } from "./httpJsonRpcClient";

/** How long a request may take before the CCU counts as unreachable. */
const REQUEST_TIMEOUT_MS = 30_000;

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
        : classifyRequestError(error);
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
