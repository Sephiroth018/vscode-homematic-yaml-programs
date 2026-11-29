import { isDeepStrictEqual } from "node:util";
import { commands, ConfigurationTarget, window, workspace } from "vscode";
import { ADD_PROFILE_COMMAND } from "./commandIds";
import { readProfiles } from "./profiles";
import type { Profile, ProfileProblem, ProfilesReading } from "./profiles";

const SECTION = "homematicYamlPrograms";
const KEY = "profiles";
export const PROFILES_SETTING = `${SECTION}.${KEY}`;

/** Reads the profiles from the setting, leaving out the entries that aren't valid. */
export function readProfileSetting(): ProfilesReading {
  return readProfiles(workspace.getConfiguration(SECTION).get(KEY));
}

/** Returns whether the setting still has the profile, with all its values as they are. */
export function isProfileInSetting(profile: Profile): boolean {
  return readProfileSetting().profiles.some((current) => isDeepStrictEqual(current, profile));
}

/** Returns whether the setting's value comes from the workspace settings, which then override the user settings. */
export function isProfileSettingInWorkspace(): boolean {
  return workspace.getConfiguration(SECTION).inspect(KEY)?.workspaceValue !== undefined;
}

/** Changes the setting where its value comes from: the workspace settings if they have it, else the user settings. */
export async function updateProfileSetting(change: (setting: unknown) => readonly unknown[]): Promise<void> {
  const configuration = workspace.getConfiguration(SECTION);
  const values = configuration.inspect(KEY);
  const isInWorkspace = isProfileSettingInWorkspace();
  await configuration.update(
    KEY,
    change(isInWorkspace ? values?.workspaceValue : values?.globalValue),
    isInWorkspace ? ConfigurationTarget.Workspace : ConfigurationTarget.Global,
  );
}

/** Returns the only profile or the one picked, or nothing when there is none or the pick was cancelled. */
export async function pickProfile(placeHolder: string): Promise<Profile | undefined> {
  const { profiles, problems } = readProfileSetting();
  if (problems.length > 0) {
    void window.showWarningMessage(`Some CCU profiles are left out: ${problems.map(describeProblem).join("; ")}.`);
  }
  const [firstProfile] = profiles;
  if (firstProfile === undefined) {
    const choice = await window.showInformationMessage("There is no CCU profile yet.", "Add Profile");
    if (choice !== undefined) {
      await commands.executeCommand(ADD_PROFILE_COMMAND);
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

function describeProblem(problem: ProfileProblem): string {
  switch (problem.kind) {
    case "notAList":
      return "the setting is not a list";
    case "notAnObject":
      return `entry ${problem.entryNumber} is not an object`;
    case "noName":
      return `entry ${problem.entryNumber} has no name`;
    case "noCcuUrl":
      return `entry ${problem.entryNumber} "${problem.name}" has no URL of the form http(s)://host[:port]`;
    case "noUsername":
      return `entry ${problem.entryNumber} "${problem.name}" has no username`;
    case "certificateOptionNotBoolean":
      return `entry ${problem.entryNumber} "${problem.name}" has an acceptsSelfSignedCertificate that is not true or false`;
    case "repeatedName":
      return `entry ${problem.entryNumber} repeats the name "${problem.name}"`;
  }
}
