import type { NoResponse } from "./httpJsonRpcClient";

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

/** Returns why a request that Node's HTTP client failed with the error got no response. */
export function classifyRequestError(error: NodeJS.ErrnoException): NoResponse {
  return error.code !== undefined && CERTIFICATE_ERROR_CODES.includes(error.code)
    ? { kind: "certificateRejected", message: error.message }
    : { kind: "unreachable", message: error.message };
}
