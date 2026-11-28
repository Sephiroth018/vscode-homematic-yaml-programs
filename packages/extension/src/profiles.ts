import type { CcuAddress } from "@vscode-homematic-yaml-programs/core";

/** A CCU to connect to, from the setting `homematicYamlPrograms.profiles`. */
export interface Profile extends CcuAddress {
  readonly name: string;
  readonly username: string;
}

export interface ProfilesReading {
  readonly profiles: readonly Profile[];
  /** Why entries of the setting were left out. */
  readonly problems: readonly string[];
}

/** Reads the profiles from the setting's value, leaving out the entries that aren't valid. */
export function readProfiles(setting: unknown): ProfilesReading {
  if (!Array.isArray(setting)) {
    return { profiles: [], problems: ["the setting is not a list"] };
  }
  const profiles: Profile[] = [];
  const problems: string[] = [];
  setting.forEach((entry: unknown, index) => {
    const profile = profileOf(entry);
    if (typeof profile === "string") {
      problems.push(`entry ${index + 1} ${profile}`);
    } else if (profiles.some(({ name }) => name === profile.name)) {
      problems.push(`entry ${index + 1} repeats the name "${profile.name}"`);
    } else {
      profiles.push(profile);
    }
  });
  return { profiles, problems };
}

/** Returns the key of a profile's password in the secret storage, which a rename of the profile keeps. */
export function passwordKey(profile: Profile): string {
  return `password:${JSON.stringify([profile.url, profile.username])}`;
}

/** Returns the profile, or what is wrong with the entry. */
function profileOf(entry: unknown): Profile | string {
  if (!isRecord(entry)) {
    return "is not an object";
  }
  const { name, url, username, acceptsSelfSignedCertificate } = entry;
  if (typeof name !== "string" || name === "") {
    return "has no name";
  }
  if (typeof url !== "string" || !isCcuUrl(url)) {
    return `"${name}" has no http or https URL`;
  }
  if (typeof username !== "string" || username === "") {
    return `"${name}" has no username`;
  }
  if (acceptsSelfSignedCertificate !== undefined && typeof acceptsSelfSignedCertificate !== "boolean") {
    return `"${name}" has an acceptsSelfSignedCertificate that is not true or false`;
  }
  return { name, url, username, acceptsSelfSignedCertificate: acceptsSelfSignedCertificate ?? false };
}

function isRecord(value: unknown): value is Readonly<Record<string, unknown>> {
  return typeof value === "object" && value !== null;
}

function isCcuUrl(text: string): boolean {
  const protocol = URL.parse(text)?.protocol;
  return protocol === "http:" || protocol === "https:";
}
