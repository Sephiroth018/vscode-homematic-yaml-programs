import { commands, window, workspace } from "vscode";
import { passwordKey, readProfiles } from "./profiles";
import type { JsonRpcCallFailure } from "@vscode-homematic-yaml-programs/core";
import type { SecretStorage } from "vscode";
import type { Connection } from "./connection";
import type { Profile } from "./profiles";

export const CONNECT_COMMAND = "homematicYamlPrograms.connect";
export const DISCONNECT_COMMAND = "homematicYamlPrograms.disconnect";
export const FORGET_PASSWORD_COMMAND = "homematicYamlPrograms.forgetPassword";

export interface CommandContext {
  readonly connection: Connection;
  readonly secrets: Pick<SecretStorage, "get" | "store" | "delete">;
}

/** Asks for a profile and connects to its CCU. */
export async function connectToCcu(context: CommandContext): Promise<void> {
  const profile = await pickProfile("CCU to connect to");
  if (profile !== undefined) {
    await connectToProfile(context, profile);
  }
}

/** Connects to the profile's CCU, asking for the password unless it's stored, after disconnecting from another. */
export async function connectToProfile(context: CommandContext, profile: Profile): Promise<void> {
  const { connection, secrets } = context;
  if (connection.state.kind === "connecting") {
    void window.showInformationMessage(`Already connecting to ${connection.state.profile.name}.`);
    return;
  }
  await disconnectFromCcu(context);
  const key = passwordKey(profile);
  const storedPassword = await secrets.get(key);
  const password =
    storedPassword ??
    (await window.showInputBox({
      title: `Connect to ${profile.name}`,
      prompt: `Password of ${profile.username}`,
      password: true,
      ignoreFocusOut: true,
    }));
  if (password === undefined) {
    return;
  }
  const result = await connection.connect(profile, password);
  switch (result.kind) {
    case "busy":
      // Another connect got there while this one asked for the password.
      void window.showInformationMessage(`Already connected or connecting to ${result.profile.name}.`);
      return;
    case "loggedIn":
      await secrets.store(key, password);
      return;
    case "refused":
      // The CCU's refusal doesn't tell a wrong password from too many sessions, so the user is asked again.
      await secrets.delete(key);
      void window.showErrorMessage(
        `${profile.name} refused the login: ${result.message}. Connect again to enter the password.`,
      );
      return;
    case "unreachable":
    case "certificateRejected":
    case "rpcError":
    case "invalidResponse":
      void window.showErrorMessage(`Connecting to ${profile.name} failed: ${describeFailure(result)}.`);
  }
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
        `Logging out of ${state.profile.name} failed: ${describeFailure(result)}. The CCU ends the session after 15 minutes.`,
      );
  }
}

/** Asks for a profile and deletes its stored password. */
export async function forgetPassword(context: CommandContext): Promise<void> {
  const profile = await pickProfile("CCU whose password to forget");
  if (profile !== undefined) {
    await context.secrets.delete(passwordKey(profile));
    void window.showInformationMessage(`Forgot the password of ${profile.username} on ${profile.name}.`);
  }
}

export function describeFailure(failure: JsonRpcCallFailure): string {
  switch (failure.kind) {
    case "unreachable":
      return `the CCU can't be reached (${failure.message})`;
    case "certificateRejected":
      return (
        `the CCU's certificate isn't trusted (${failure.message}); ` +
        "if the CCU uses a certificate it signed itself, set acceptsSelfSignedCertificate in the profile"
      );
    case "rpcError":
      return `the CCU returned error ${failure.code} (${failure.message})`;
    case "invalidResponse":
      return `the CCU's answer is no JSON-RPC response (${failure.message})`;
  }
}

/** Returns the only profile or the one picked, or nothing when there is none or the pick was cancelled. */
async function pickProfile(placeHolder: string): Promise<Profile | undefined> {
  const { profiles, problems } = readProfiles(workspace.getConfiguration("homematicYamlPrograms").get("profiles"));
  if (problems.length > 0) {
    void window.showWarningMessage(`Some CCU profiles are left out: ${problems.join("; ")}.`);
  }
  const [firstProfile] = profiles;
  if (firstProfile === undefined) {
    const choice = await window.showInformationMessage("There is no CCU profile yet.", "Open Settings");
    if (choice !== undefined) {
      await commands.executeCommand("workbench.action.openSettings", "homematicYamlPrograms.profiles");
    }
    return undefined;
  }
  if (profiles.length === 1) {
    return firstProfile;
  }
  const picked = await window.showQuickPick(
    profiles.map((profile) => ({ label: profile.name, description: profile.url, profile })),
    { placeHolder },
  );
  return picked?.profile;
}
