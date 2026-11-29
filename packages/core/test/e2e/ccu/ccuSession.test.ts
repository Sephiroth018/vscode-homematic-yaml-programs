import { getCACertificates, setDefaultCACertificates } from "node:tls";
import { afterAll, afterEach, assert, beforeAll, beforeEach, describe, expect, test, vi } from "vitest";
import { CcuSession } from "../../../src/ccu/ccuSession";
import { HttpJsonRpcClient } from "../../../src/ccu/httpJsonRpcClient";
import { NodeHttpTransport } from "../../../src/ccu/nodeHttpTransport";
import { SystemScheduler } from "../../../src/systemScheduler";
import {
  TEST_CCU_HTTP_URL,
  TEST_CCU_HTTPS_URL,
  testCcuCaCertificate,
  testCcuCredentials,
  useTestCcuCertificate,
} from "../../support/testCcu";
import type { LoginResult } from "../../../src/ccu/ccuSession";

// A port of the loopback interface that nothing listens on.
const CLOSED_URL = "http://127.0.0.1:8099";
// Changing the certificate restarts the CCU's web server, which takes a few seconds.
const CERTIFICATE_CHANGE_TIMEOUT_MS = 60_000;

describe("CcuSession", () => {
  let logins: LoginResult[];

  async function logIn(url: string, acceptsSelfSignedCertificate: boolean, password?: string): Promise<LoginResult> {
    const client = new HttpJsonRpcClient(new NodeHttpTransport({ url, acceptsSelfSignedCertificate }));
    const credentials = testCcuCredentials();
    const result = await CcuSession.logIn(
      client,
      { ...credentials, password: password ?? credentials.password },
      { scheduler: new SystemScheduler(), onLost: vi.fn() },
    );
    logins.push(result);
    return result;
  }

  beforeEach(() => {
    logins = [];
  });

  afterEach(async () => {
    // A session left open would count against the CCU's limit until it times out.
    await Promise.all(logins.map(async (login) => (login.kind === "loggedIn" ? login.session.logOut() : login)));
  });

  test("the password over http logs in", async () => {
    const result = await logIn(TEST_CCU_HTTP_URL, false);

    expect(result.kind).toBe("loggedIn");
  });

  test("a session over http logs out", async () => {
    const login = await logIn(TEST_CCU_HTTP_URL, false);
    assert(login.kind === "loggedIn");

    const result = await login.session.logOut();

    expect(result).toStrictEqual({ kind: "loggedOut" });
  });

  test("a wrong password is refused", async () => {
    const result = await logIn(TEST_CCU_HTTP_URL, false, "wrong");

    expect(result).toStrictEqual({ kind: "refused", message: "invalid credentials or too many sessions" });
  });

  describe("over https with the CCU's self-signed certificate", () => {
    beforeAll(async () => {
      await useTestCcuCertificate("selfSigned");
    }, CERTIFICATE_CHANGE_TIMEOUT_MS);

    test("not accepting the certificate rejects it", async () => {
      const result = await logIn(TEST_CCU_HTTPS_URL, false);

      expect(result.kind).toBe("certificateRejected");
    });

    test("accepting the certificate logs in", async () => {
      const result = await logIn(TEST_CCU_HTTPS_URL, true);

      expect(result.kind).toBe("loggedIn");
    });
  });

  describe("over https with a certificate from a trusted CA", () => {
    const defaultCaCertificates = getCACertificates("default");

    beforeAll(async () => {
      await useTestCcuCertificate("testCa");
      setDefaultCACertificates([...defaultCaCertificates, await testCcuCaCertificate()]);
    }, CERTIFICATE_CHANGE_TIMEOUT_MS);

    afterAll(async () => {
      setDefaultCACertificates(defaultCaCertificates);
      await useTestCcuCertificate("selfSigned");
    }, CERTIFICATE_CHANGE_TIMEOUT_MS);

    test("not accepting a self-signed certificate logs in", async () => {
      const result = await logIn(TEST_CCU_HTTPS_URL, false);

      expect(result.kind).toBe("loggedIn");
    });
  });

  test("a port nobody listens on is unreachable", async () => {
    const result = await logIn(CLOSED_URL, false);

    expect(result.kind).toBe("unreachable");
  });
});
