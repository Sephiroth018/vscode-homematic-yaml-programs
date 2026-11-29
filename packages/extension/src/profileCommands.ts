import { isDeepStrictEqual } from "node:util";
import { commands, window } from "vscode";
import { PROFILES_VIEW } from "./commandIds";
import { connectToProfile, disconnectFromCcu } from "./commands";
import { askForProfile } from "./profileInput";
import { passwordKey, withoutProfile, withProfile } from "./profiles";
import {
  isProfileSettingInWorkspace,
  pickProfile,
  PROFILES_SETTING,
  readProfileSetting,
  updateProfileSetting,
} from "./profileSetting";
import type { CommandContext } from "./commands";
import type { Profile } from "./profiles";

/** Asks for a new profile and adds it to the setting, then connects to it, or offers to while another connection is open. */
export async function addProfile(context: CommandContext): Promise<void> {
  const profile = await askForProfile(readProfileSetting().profiles);
  if (profile === undefined) {
    return;
  }
  await updateProfileSetting((setting) => withProfile(setting, profile));
  if (context.connection.state.kind === "disconnected") {
    await connectToProfile(context, profile);
    return;
  }
  // Connecting without asking would log out of the CCU connected to.
  const choice = await window.showInformationMessage(`Added the CCU profile ${profile.name}.`, "Connect");
  if (choice !== undefined) {
    await connectToProfile(context, profile);
  }
}

/** Asks for the profile's new values, asking for the profile unless it's given, and changes it in the setting. */
export async function editProfile(context: CommandContext, profile?: Profile): Promise<void> {
  const current = profile ?? (await pickProfile("CCU profile to edit"));
  if (current === undefined) {
    return;
  }
  const { profiles } = readProfileSetting();
  // A view item can outlive its entry, when the setting was changed in settings.json since.
  if (!profiles.some(({ name }) => name === current.name)) {
    void window.showWarningMessage(`There is no CCU profile named ${current.name} anymore.`);
    return;
  }
  const edited = await askForProfile(profiles, current);
  if (edited === undefined) {
    return;
  }
  await updateProfileSetting((setting) => withProfile(setting, edited, current.name));
  // A new URL or username has a password of its own.
  if (passwordKey(edited) !== passwordKey(current)) {
    await deleteUnsharedPassword(context, current, profiles);
  }
}

/** Removes the profile from the setting after asking, asking for the profile unless it's given, with its password. */
export async function removeProfile(context: CommandContext, profile?: Profile): Promise<void> {
  const target = profile ?? (await pickProfile("CCU profile to remove"));
  if (target === undefined) {
    return;
  }
  const choice = await window.showWarningMessage(
    `Remove the CCU profile ${target.name}?`,
    { modal: true, detail: "Its stored password is deleted too." },
    "Remove",
  );
  if (choice === undefined) {
    return;
  }
  const { profiles } = readProfileSetting();
  await updateProfileSetting((setting) => withoutProfile(setting, target.name));
  await deleteUnsharedPassword(context, target, profiles);
}

/** Logs out when the setting no longer has the connection's profile as it connected, after the setting changed. */
export async function disconnectFromChangedProfile(context: CommandContext): Promise<void> {
  const { state } = context.connection;
  if (state.kind === "disconnected") {
    return;
  }
  const isUnchanged = readProfileSetting().profiles.some((profile) => isDeepStrictEqual(profile, state.profile));
  if (!isUnchanged) {
    void window.showInformationMessage(`Disconnected from ${state.profile.name}, as its profile changed.`);
    await disconnectFromCcu(context);
  }
}

/** Shows the view of the CCU profiles. */
export async function showProfiles(): Promise<void> {
  // VS Code adds a focus command for every view.
  await commands.executeCommand(`${PROFILES_VIEW}.focus`);
}

/** Opens the settings.json that holds the profiles, at the setting. */
export async function editProfilesJson(): Promise<void> {
  const command = isProfileSettingInWorkspace()
    ? "workbench.action.openWorkspaceSettingsFile"
    : "workbench.action.openSettingsJson";
  await commands.executeCommand(command, { revealSetting: { key: PROFILES_SETTING, edit: true } });
}

/** Deletes the profile's stored password, unless another profile logs in with the same URL and username. */
async function deleteUnsharedPassword(
  context: CommandContext,
  profile: Profile,
  profiles: readonly Profile[],
): Promise<void> {
  const key = passwordKey(profile);
  const isShared = profiles.some((other) => other.name !== profile.name && passwordKey(other) === key);
  if (!isShared) {
    await context.secrets.delete(key);
  }
}
