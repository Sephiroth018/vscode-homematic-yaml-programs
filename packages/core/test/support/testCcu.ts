import { execFile } from "node:child_process";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { promisify } from "node:util";
import { vi } from "vitest";
import { CcuSession } from "../../src/ccu/ccuSession";
import { HttpJsonRpcClient } from "../../src/ccu/httpJsonRpcClient";
import { NodeHttpTransport } from "../../src/ccu/nodeHttpTransport";
import { SystemScheduler } from "../../src/systemScheduler";
import type { LoginResult } from "../../src/ccu/ccuSession";
import type { CcuAddress } from "../../src/ccu/nodeHttpTransport";

const TEST_CCU_FOLDER = join(import.meta.dirname, "../../../../test-ccu");

/** The test CCU's addresses (its README, "What you get"). */
export const TEST_CCU_HTTP_URL = "http://127.0.0.1:8080";
export const TEST_CCU_HTTPS_URL = "https://127.0.0.1:8443";

/** Returns the user and password the seed gives the test CCU, from its git-ignored `.env`. */
export function testCcuCredentials(): { readonly username: string; readonly password: string } {
  process.loadEnvFile(join(TEST_CCU_FOLDER, ".env"));
  const password = process.env.CCU_ADMIN_PASSWORD;
  if (password === undefined) {
    throw new Error("test-ccu/.env sets no CCU_ADMIN_PASSWORD");
  }
  return { username: "Admin", password };
}

/** Logs in to the test CCU, with its own password unless another is given. */
export async function logInToTestCcu(address: CcuAddress, password?: string): Promise<LoginResult> {
  const credentials = testCcuCredentials();
  return CcuSession.logIn(
    new HttpJsonRpcClient(new NodeHttpTransport(address)),
    { ...credentials, password: password ?? credentials.password },
    { scheduler: new SystemScheduler(), onLost: vi.fn() },
  );
}

/**
 * Gives the test CCU's https a certificate from the test CA, as `npm run ccu:cert` does, or its own self-signed one back,
 * as `npm run ccu:cert:remove` does.
 */
export async function useTestCcuCertificate(certificate: "testCa" | "selfSigned"): Promise<void> {
  const action = certificate === "testCa" ? "install" : "remove";
  await promisify(execFile)("docker", [
    "compose",
    "--file",
    join(TEST_CCU_FOLDER, "compose.yaml"),
    "exec",
    "-T",
    "ccu",
    "sh",
    "/cert/cert.sh",
    action,
  ]);
}

/** Returns the test CA's certificate, which {@link useTestCcuCertificate} makes the first time. */
export async function testCcuCaCertificate(): Promise<string> {
  return readFile(join(TEST_CCU_FOLDER, "cert/out/ca.pem"), "utf8");
}
