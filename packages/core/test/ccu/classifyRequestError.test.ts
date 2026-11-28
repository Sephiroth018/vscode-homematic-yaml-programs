import { describe, expect, test } from "vitest";
import { noResponseFor } from "../../src/ccu/classifyRequestError";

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
