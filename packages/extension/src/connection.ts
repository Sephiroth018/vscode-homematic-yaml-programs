import { CcuSession, createJsonRpcClient } from "@vscode-homematic-yaml-programs/core";
import type {
  HttpTransport,
  JsonRpcCallFailure,
  LoginResult,
  LogoutResult,
  Scheduler,
} from "@vscode-homematic-yaml-programs/core";
import type { Profile } from "./profiles";

export type ConnectionState =
  | { readonly kind: "disconnected" }
  | { readonly kind: "connecting"; readonly profile: Profile }
  | { readonly kind: "connected"; readonly profile: Profile; readonly session: CcuSession };

export interface ConnectionDependencies {
  readonly createTransport: (profile: Profile) => HttpTransport;
  readonly scheduler: Scheduler;
  readonly onStateChange: (state: ConnectionState) => void;
  /** Called when a connected session is lost, after the state changed to disconnected. */
  readonly onSessionLost: (profile: Profile, failure: JsonRpcCallFailure) => void;
}

/** The extension's connection to one CCU at a time. */
export class Connection {
  readonly #dependencies: ConnectionDependencies;
  #state: ConnectionState = { kind: "disconnected" };
  #pendingLogin: Promise<LoginResult> | undefined;

  constructor(dependencies: ConnectionDependencies) {
    this.#dependencies = dependencies;
  }

  get state(): ConnectionState {
    return this.#state;
  }

  /** Logs in to the profile's CCU; only while disconnected. */
  async connect(profile: Profile, password: string): Promise<LoginResult> {
    if (this.#state.kind !== "disconnected") {
      throw new Error(`connect called while ${this.#state.kind}`);
    }
    this.#setState({ kind: "connecting", profile });
    const client = createJsonRpcClient(this.#dependencies.createTransport(profile));
    this.#pendingLogin = CcuSession.logIn(
      client,
      { username: profile.username, password },
      {
        scheduler: this.#dependencies.scheduler,
        onLost: (failure) => {
          this.#loseSession(profile, failure);
        },
      },
    );
    const result = await this.#pendingLogin;
    this.#pendingLogin = undefined;
    this.#setState(
      result.kind === "loggedIn" ? { kind: "connected", profile, session: result.session } : { kind: "disconnected" },
    );
    return result;
  }

  /** Logs out, after the login under way if there is one. */
  async disconnect(): Promise<LogoutResult> {
    await this.#pendingLogin;
    if (this.#state.kind !== "connected") {
      return { kind: "loggedOut" };
    }
    const { session } = this.#state;
    this.#setState({ kind: "disconnected" });
    return session.logOut();
  }

  #loseSession(profile: Profile, failure: JsonRpcCallFailure): void {
    this.#setState({ kind: "disconnected" });
    this.#dependencies.onSessionLost(profile, failure);
  }

  #setState(state: ConnectionState): void {
    this.#state = state;
    this.#dependencies.onStateChange(state);
  }
}
