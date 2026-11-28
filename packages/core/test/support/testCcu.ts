import { join } from "node:path";

/** The test CCU's addresses (its README, "What you get"). */
export const TEST_CCU_HTTP_URL = "http://127.0.0.1:8080";
export const TEST_CCU_HTTPS_URL = "https://127.0.0.1:8443";

/** Returns the user and password the seed gives the test CCU, from its git-ignored `.env`. */
export function testCcuCredentials(): { readonly username: string; readonly password: string } {
  // eslint-disable-next-line n/no-unsupported-features/node-builtins -- only tests call it, on a Node from 24.10 on, where it's stable.
  process.loadEnvFile(join(import.meta.dirname, "../../../../test-ccu/.env"));
  const password = process.env.CCU_ADMIN_PASSWORD;
  if (password === undefined) {
    throw new Error("test-ccu/.env sets no CCU_ADMIN_PASSWORD");
  }
  return { username: "Admin", password };
}
