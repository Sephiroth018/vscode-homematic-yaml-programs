import { sessionParams } from "./jsonRpcWire";
import type { Scheduler } from "../systemScheduler";
import type { JsonRpcCallFailure, JsonRpcClient } from "./httpJsonRpcClient";

/** How long the CCU keeps a session without a request (`session_timeout`). */
const SESSION_TIMEOUT_MS = 900_000;

/** How often a session is renewed, so that renewals that don't reach the CCU can be tried again in time. */
export const RENEW_INTERVAL_MS = 300_000;

/** The error code of `Session.login` for wrong credentials, and also for too many open sessions. */
const LOGIN_REFUSED_CODE = 501;

/**
 * The error code for a method whose level is above the session's, which is 0 without a session (`checkPrivilegeLevel`).
 * So it means a lost session for `Session.renew`, but for `ReGa.runScript` also a user who isn't an admin.
 */
const PRIVILEGE_DENIED_CODE = 400;

interface Credentials {
  readonly username: string;
  readonly password: string;
}

export interface SessionOptions {
  readonly scheduler: Scheduler;
  /**
   * Called when the CCU refuses a renewal, scheduled or made because a script call found the session gone, or when
   * renewals have failed until the session has timed out, after which the session is closed.
   */
  readonly onLost: (failure: JsonRpcCallFailure) => void;
}

export type LoginResult =
  | { readonly kind: "loggedIn"; readonly session: CcuSession }
  | { readonly kind: "refused"; readonly message: string }
  | JsonRpcCallFailure;

export type LogoutResult = { readonly kind: "loggedOut" } | JsonRpcCallFailure;

export type ScriptResult = { readonly kind: "scriptRun"; readonly output: string } | JsonRpcCallFailure;

/** A login on a CCU, renewed until it's logged out or lost. */
export class CcuSession {
  readonly #client: JsonRpcClient;
  readonly #id: string;
  readonly #onLost: (failure: JsonRpcCallFailure) => void;
  readonly #stopRenewing: () => void;
  #isOpen = true;
  /** The renewals that failed since the last one that succeeded. */
  #failedRenewals = 0;

  private constructor(client: JsonRpcClient, id: string, options: SessionOptions) {
    this.#client = client;
    this.#id = id;
    this.#onLost = options.onLost;
    this.#stopRenewing = options.scheduler.repeat(() => {
      void this.#renew();
    }, RENEW_INTERVAL_MS);
  }

  static async logIn(client: JsonRpcClient, credentials: Credentials, options: SessionOptions): Promise<LoginResult> {
    const result = await client.call("Session.login", {
      username: credentials.username,
      password: credentials.password,
    });
    switch (result.kind) {
      case "success":
        return typeof result.result === "string"
          ? { kind: "loggedIn", session: new CcuSession(client, result.result, options) }
          : { kind: "invalidResponse", message: "the login returned no session ID" };
      case "rpcError":
        return result.code === LOGIN_REFUSED_CODE ? { kind: "refused", message: result.message } : result;
      case "unreachable":
      case "certificateRejected":
      case "invalidResponse":
        return result;
    }
  }

  /**
   * Runs an HM Script on the CCU and returns what it wrote. The CCU reports no error of the script itself: one that
   * fails just writes less. A call the CCU denies because the session is gone loses the session before it returns.
   */
  async runScript(script: string): Promise<ScriptResult> {
    const result = await this.#client.call("ReGa.runScript", { ...sessionParams(this.#id), script });
    if (result.kind !== "success") {
      if (result.kind === "rpcError" && result.code === PRIVILEGE_DENIED_CODE && this.#isOpen) {
        await this.#loseSessionIfGone();
      }
      return result;
    }
    return typeof result.result === "string"
      ? { kind: "scriptRun", output: result.result }
      : { kind: "invalidResponse", message: "the script returned no output" };
  }

  /** Stops renewing and logs out, unless the session is already lost. */
  async logOut(): Promise<LogoutResult> {
    if (!this.#isOpen) {
      return { kind: "loggedOut" };
    }
    this.#close();
    const result = await this.#client.call("Session.logout", sessionParams(this.#id));
    return result.kind === "success" ? { kind: "loggedOut" } : result;
  }

  async #renew(): Promise<void> {
    const result = await this.#client.call("Session.renew", sessionParams(this.#id));
    // A logout while the renewal was under way has closed the session already.
    if (!this.#isOpen) {
      return;
    }
    if (result.kind === "success") {
      this.#failedRenewals = 0;
      return;
    }
    this.#failedRenewals += 1;
    // Only the CCU's error says the session is gone; a renewal that didn't reach it is tried again, unless the next try
    // would come when the session times out, counted from the last renewal that succeeded.
    const maxFailedRenewals = SESSION_TIMEOUT_MS / RENEW_INTERVAL_MS - 1;
    if (result.kind === "rpcError" || this.#failedRenewals >= maxFailedRenewals) {
      this.#lose(result);
    }
  }

  /** Renews the open session and loses it if the CCU refuses, without counting a renewal that doesn't reach the CCU. */
  async #loseSessionIfGone(): Promise<void> {
    const result = await this.#client.call("Session.renew", sessionParams(this.#id));
    // A logout or another renewal may have closed the session meanwhile.
    if (this.#isOpen && result.kind === "rpcError") {
      this.#lose(result);
    }
  }

  #lose(failure: JsonRpcCallFailure): void {
    this.#close();
    this.#onLost(failure);
  }

  #close(): void {
    this.#isOpen = false;
    this.#stopRenewing();
  }
}
