import { sessionParams } from "./jsonRpcWire";
import type { JsonRpcCallFailure, JsonRpcClient } from "./jsonRpcClient";

/** How often a session is renewed: the CCU ends one after 900 s without a request (`session_timeout`). */
export const RENEW_INTERVAL_MS = 300_000;

/** The error code of `Session.login` for wrong credentials, and also for too many open sessions. */
const LOGIN_REFUSED_CODE = 501;

/** Calls a function repeatedly, standing in for the clock. */
export interface Scheduler {
  /** Calls `callback` every `intervalMs` until the returned function is called. */
  repeat(callback: () => void, intervalMs: number): () => void;
}

/** Schedules with the system clock. */
export class SystemScheduler implements Scheduler {
  repeat(callback: () => void, intervalMs: number): () => void {
    const timer = setInterval(callback, intervalMs);
    return () => {
      clearInterval(timer);
    };
  }
}

interface Credentials {
  readonly username: string;
  readonly password: string;
}

export interface SessionOptions {
  readonly scheduler: Scheduler;
  /** Called when renewing fails, after which the session is closed. */
  readonly onLost: (failure: JsonRpcCallFailure) => void;
}

export type LoginResult =
  | { readonly kind: "loggedIn"; readonly session: CcuSession }
  | { readonly kind: "refused"; readonly message: string }
  | JsonRpcCallFailure;

export type LogoutResult = { readonly kind: "loggedOut" } | JsonRpcCallFailure;

/** A login on a CCU, renewed until it's logged out or lost. */
export class CcuSession {
  readonly #client: JsonRpcClient;
  readonly #id: string;
  readonly #onLost: (failure: JsonRpcCallFailure) => void;
  readonly #stopRenewing: () => void;
  #isOpen = true;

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
    if (result.kind !== "success" && this.#isOpen) {
      this.#close();
      this.#onLost(result);
    }
  }

  #close(): void {
    this.#isOpen = false;
    this.#stopRenewing();
  }
}
