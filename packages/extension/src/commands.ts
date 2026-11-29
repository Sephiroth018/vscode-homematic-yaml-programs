import { window } from "vscode";
import { passwordKey, withProfile } from "./profiles";
import { isProfileInSetting, pickProfile, updateProfileSetting } from "./profileSetting";
import type { JsonRpcCallFailure } from "@vscode-homematic-yaml-programs/core";
import type { SecretStorage } from "vscode";
import type { Connection } from "./connection";
import type { Profile } from "./profiles";

export interface CommandContext {
  readonly connection: Connection;
  readonly secrets: Pick<SecretStorage, "get" | "store" | "delete">;
}

/** Connects to the profile's CCU, asking for the profile unless it's given. */
export async function connectToCcu(context: CommandContext, profile?: Profile): Promise<void> {
  const target = profile ?? (await pickProfile("CCU to connect to"));
  if (target !== undefined) {
    await connectToProfile(context, target);
  }
}

/**
 * Connects to the profile's CCU, asking for the password unless it's stored, and only then disconnects from another, so
 * that cancelling keeps the connection.
 */
export async function connectToProfile(context: CommandContext, profile: Profile): Promise<void> {
  const { connection, secrets } = context;
  const initialState = connection.state;
  if (initialState.kind === "connecting") {
    void window.showInformationMessage(`Already connecting to ${initialState.profile.name}.`);
    return;
  }
  const password = (await secrets.get(passwordKey(profile))) ?? (await askForPassword(profile));
  if (password === undefined) {
    return;
  }
  // Another command can have connected or disconnected while this one asked for the password.
  if (connection.state !== initialState && connection.state.kind !== "disconnected") {
    void window.showInformationMessage(`Already connected or connecting to ${connection.state.profile.name}.`);
    return;
  }
  await disconnectFromCcu(context);
  await logIn(context, profile, password);
}

async function askForPassword(profile: Profile): Promise<string | undefined> {
  return window.showInputBox({
    title: `Connect to ${profile.name}`,
    prompt: `Password of ${profile.username}`,
    password: true,
    ignoreFocusOut: true,
  });
}

/** Connects with the password and stores it once the CCU accepts it. */
async function logIn(context: CommandContext, profile: Profile, password: string): Promise<void> {
  const result = await context.connection.connect(profile, password);
  switch (result.kind) {
    case "busy":
      // Another connect got there while this one asked for the password.
      void window.showInformationMessage(`Already connected or connecting to ${result.profile.name}.`);
      return;
    case "loggedIn":
      await context.secrets.store(passwordKey(profile), password);
      return;
    case "refused":
      await offerPasswordChoices(context, profile, result.message);
      return;
    case "certificateRejected":
      await offerAcceptingCertificate(context, profile, password, result);
      return;
    case "unreachable":
    case "rpcError":
    case "invalidResponse":
      void window.showErrorMessage(`Connecting to ${profile.name} failed. ${describeFailure(result)}`);
  }
}

/** Reports a refused login and offers to enter the password anew or to forget it. */
async function offerPasswordChoices(context: CommandContext, profile: Profile, message: string): Promise<void> {
  // The CCU's refusal doesn't tell a wrong password from too many sessions, so the stored password stays.
  // The choices are told apart by their kind, as their titles are translated.
  const choice = await window.showErrorMessage(
    `${profile.name} refused the login: ${message}.`,
    { title: "Enter Password", kind: "enterPassword" } as const,
    { title: "Forget Password", kind: "forgetPassword" } as const,
  );
  if (choice === undefined || !isUnchangedSinceOffer(profile)) {
    return;
  }
  switch (choice.kind) {
    case "enterPassword": {
      const password = await askForPassword(profile);
      if (password !== undefined) {
        await logIn(context, profile, password);
      }
      return;
    }
    case "forgetPassword":
      await forgetProfilePassword(context, profile);
  }
}

/** Reports a rejected certificate and offers to accept the CCU's self-signed one in the profile, then to connect again. */
async function offerAcceptingCertificate(
  context: CommandContext,
  profile: Profile,
  password: string,
  failure: JsonRpcCallFailure,
): Promise<void> {
  const choice = await window.showErrorMessage(
    `Connecting to ${profile.name} failed. ${describeFailure(failure)}`,
    "Accept Self-Signed Certificate",
  );
  if (choice === undefined || !isUnchangedSinceOffer(profile)) {
    return;
  }
  const accepting = { ...profile, acceptsSelfSignedCertificate: true };
  await updateProfileSetting((setting) => withProfile(setting, accepting, profile.name));
  await logIn(context, accepting, password);
}

/**
 * Returns whether the setting still has the profile as it was when a choice was offered for it, which can be open for a
 * long time, and says so when it hasn't.
 */
export function isUnchangedSinceOffer(profile: Profile): boolean {
  const isUnchanged = isProfileInSetting(profile);
  if (!isUnchanged) {
    void window.showWarningMessage(`The CCU profile ${profile.name} changed in the meantime, so nothing was done.`);
  }
  return isUnchanged;
}

/** Logs out of the CCU, if connected. */
export async function disconnectFromCcu(context: CommandContext): Promise<void> {
  const { state } = context.connection;
  if (state.kind === "disconnected") {
    return;
  }
  const result = await context.connection.disconnect();
  switch (result.kind) {
    case "loggedOut":
      return;
    case "unreachable":
    case "certificateRejected":
    case "rpcError":
    case "invalidResponse":
      void window.showWarningMessage(
        `Logging out of ${state.profile.name} failed. ${describeFailure(result)} The CCU ends the session after 15 minutes.`,
      );
  }
}

/** Deletes the profile's stored password, asking for the profile unless it's given. */
export async function forgetPassword(context: CommandContext, profile?: Profile): Promise<void> {
  const target = profile ?? (await pickProfile("CCU whose password to forget"));
  if (target !== undefined) {
    await forgetProfilePassword(context, target);
  }
}

async function forgetProfilePassword(context: CommandContext, profile: Profile): Promise<void> {
  await context.secrets.delete(passwordKey(profile));
  void window.showInformationMessage(`Forgot the password of ${profile.username} on ${profile.name}.`);
}

/** Returns the failure as whole sentences, which a message puts after its own, so that each is translated on its own. */
export function describeFailure(failure: JsonRpcCallFailure): string {
  switch (failure.kind) {
    case "unreachable":
      return `The CCU can't be reached (${failure.message}).`;
    case "certificateRejected":
      return (
        `The CCU's certificate isn't trusted (${failure.message}). ` +
        "If the CCU uses a certificate it signed itself, its profile can accept it, which accepts any certificate for this CCU."
      );
    case "rpcError":
      return `The CCU returned error ${failure.code} (${failure.message}).`;
    case "invalidResponse":
      return `The CCU's answer is no JSON-RPC response (${failure.message}).`;
  }
}
