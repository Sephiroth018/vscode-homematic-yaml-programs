import { CcuSession } from "@vscode-homematic-yaml-programs/core";
import type {
  JsonRpcCallFailure,
  JsonRpcClient,
  LoginResult,
  LogoutResult,
  Scheduler,
} from "@vscode-homematic-yaml-programs/core";
import type { Profile } from "./profiles";

export type ConnectionState =
  | { readonly kind: "disconnected" }
  | { readonly kind: "connecting"; readonly profile: Profile; readonly login: Promise<LoginResult> }
  | { readonly kind: "connected"; readonly profile: Profile; readonly session: CcuSession };

/** Returns the state's kind if the state is the profile's, else disconnected. */
export function profileConnectionState(state: ConnectionState, profile: Profile): ConnectionState["kind"] {
  return state.kind !== "disconnected" && state.profile.name === profile.name ? state.kind : "disconnected";
}

/** A connect's result: the login's, or that another connection is open or opening. */
type ConnectResult = LoginResult | { readonly kind: "busy"; readonly profile: Profile };

export interface ConnectionDependencies {
  readonly createClient: (profile: Profile) => JsonRpcClient;
  readonly scheduler: Scheduler;
  readonly onStateChange: (state: ConnectionState) => void;
  /** Called when a connected session is lost, after the state changed to disconnected. */
  readonly onSessionLost: (profile: Profile, failure: JsonRpcCallFailure) => void;
}

/** The extension's connection to one CCU at a time. */
export class Connection {
  readonly #dependencies: ConnectionDependencies;
  #state: ConnectionState = { kind: "disconnected" };

  constructor(dependencies: ConnectionDependencies) {
    this.#dependencies = dependencies;
  }

  get state(): ConnectionState {
    return this.#state;
  }

  /** Logs in to the profile's CCU, unless another connection is open or opening. */
  async connect(profile: Profile, password: string): Promise<ConnectResult> {
    if (this.#state.kind !== "disconnected") {
      return { kind: "busy", profile: this.#state.profile };
    }
    const login = CcuSession.logIn(
      this.#dependencies.createClient(profile),
      { username: profile.username, password },
      {
        scheduler: this.#dependencies.scheduler,
        onLost: (failure) => {
          this.#setState({ kind: "disconnected" });
          this.#dependencies.onSessionLost(profile, failure);
        },
      },
    );
    this.#setState({ kind: "connecting", profile, login });
    const result = await login;
    this.#setState(
      result.kind === "loggedIn" ? { kind: "connected", profile, session: result.session } : { kind: "disconnected" },
    );
    return result;
  }

  /** Logs out, after the login under way if there is one. */
  async disconnect(): Promise<LogoutResult> {
    if (this.#state.kind === "connecting") {
      await this.#state.login;
    }
    if (this.#state.kind !== "connected") {
      return { kind: "loggedOut" };
    }
    const { session } = this.#state;
    this.#setState({ kind: "disconnected" });
    return session.logOut();
  }

  #setState(state: ConnectionState): void {
    this.#state = state;
    this.#dependencies.onStateChange(state);
  }
}
