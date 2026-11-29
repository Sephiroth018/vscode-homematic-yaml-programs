import type { CcuAddress } from "@vscode-homematic-yaml-programs/core";

/** A CCU to connect to, from the setting `homematicYamlPrograms.profiles`. */
export interface Profile extends CcuAddress {
  readonly name: string;
  readonly username: string;
}

/** Why the setting, or one of its entries, gives no profile. An entry's number counts from 1. */
export type ProfileProblem =
  | { readonly kind: "notAList" }
  | { readonly kind: "notAnObject"; readonly entryNumber: number }
  | { readonly kind: "noName"; readonly entryNumber: number }
  | { readonly kind: "noCcuUrl"; readonly entryNumber: number; readonly name: string }
  | { readonly kind: "noUsername"; readonly entryNumber: number; readonly name: string }
  | { readonly kind: "certificateOptionNotBoolean"; readonly entryNumber: number; readonly name: string }
  | { readonly kind: "repeatedName"; readonly entryNumber: number; readonly name: string };

export interface ProfilesReading {
  readonly profiles: readonly Profile[];
  /** Why entries of the setting were left out. */
  readonly problems: readonly ProfileProblem[];
}

/** Reads the profiles from the setting's value, leaving out the entries that aren't valid. */
export function readProfiles(setting: unknown): ProfilesReading {
  if (!Array.isArray(setting)) {
    return { profiles: [], problems: [{ kind: "notAList" }] };
  }
  const profiles: Profile[] = [];
  const problems: ProfileProblem[] = [];
  setting.forEach((entry: unknown, index) => {
    const entryNumber = index + 1;
    const profile = profileOf(entry, entryNumber);
    if ("kind" in profile) {
      problems.push(profile);
    } else if (profiles.some(({ name }) => name === profile.name)) {
      problems.push({ kind: "repeatedName", entryNumber, name: profile.name });
    } else {
      profiles.push(profile);
    }
  });
  return { profiles, problems };
}

/**
 * Returns the setting's value with the profile's entry in place of the profile named `replacedName`, or added at the
 * end without one. The other entries stay as they are, including those that aren't valid profiles.
 */
export function withProfile(setting: unknown, profile: Profile, replacedName?: string): readonly unknown[] {
  const entries = entriesOf(setting);
  const index = replacedName === undefined ? -1 : indexOfProfile(entries, replacedName);
  return index === -1 ? [...entries, entryOf(profile)] : entries.with(index, entryOf(profile));
}

/** Returns the setting's value without the entry of the profile named `name`. */
export function withoutProfile(setting: unknown, name: string): readonly unknown[] {
  const entries = entriesOf(setting);
  const index = indexOfProfile(entries, name);
  return index === -1 ? entries : entries.toSpliced(index, 1);
}

/** Returns the key of a profile's password in the secret storage, which a rename of the profile keeps. */
export function passwordKey(profile: Profile): string {
  return `password:${JSON.stringify([profile.url, profile.username])}`;
}

/** Returns the URL's origin, so that one CCU has one spelling, or nothing unless it is a CCU's http(s) address. */
export function ccuOrigin(text: string): string | undefined {
  const url = URL.parse(text);
  // The API's path is absolute, so a path in the profile's URL would be lost.
  const isCcuAddress =
    (url?.protocol === "http:" || url?.protocol === "https:") &&
    url.pathname === "/" &&
    url.search === "" &&
    url.hash === "";
  return isCcuAddress ? url.origin : undefined;
}

/** Returns the profile, or what is wrong with the entry. */
function profileOf(entry: unknown, entryNumber: number): Profile | ProfileProblem {
  if (!isRecord(entry)) {
    return { kind: "notAnObject", entryNumber };
  }
  const { name, url, username, acceptsSelfSignedCertificate } = entry;
  if (typeof name !== "string" || name.trim() === "") {
    return { kind: "noName", entryNumber };
  }
  const origin = typeof url === "string" ? ccuOrigin(url) : undefined;
  if (origin === undefined) {
    return { kind: "noCcuUrl", entryNumber, name };
  }
  if (typeof username !== "string" || username.trim() === "") {
    return { kind: "noUsername", entryNumber, name };
  }
  if (acceptsSelfSignedCertificate !== undefined && typeof acceptsSelfSignedCertificate !== "boolean") {
    return { kind: "certificateOptionNotBoolean", entryNumber, name };
  }
  return {
    name: name.trim(),
    url: origin,
    username: username.trim(),
    acceptsSelfSignedCertificate: acceptsSelfSignedCertificate ?? false,
  };
}

/** Returns the profile's entry in the setting, without the certificate option while it has its default. */
function entryOf(profile: Profile): Readonly<Record<string, unknown>> {
  const { name, url, username, acceptsSelfSignedCertificate } = profile;
  return acceptsSelfSignedCertificate ? { name, url, username, acceptsSelfSignedCertificate } : { name, url, username };
}

/** Returns the setting's entries; a value that is no list has none. */
function entriesOf(setting: unknown): readonly unknown[] {
  return Array.isArray(setting) ? setting : [];
}

/** Returns the index of the entry {@link readProfiles} reads as the profile named `name`: the first valid one. */
function indexOfProfile(entries: readonly unknown[], name: string): number {
  return entries.findIndex((entry, index) => {
    const profile = profileOf(entry, index + 1);
    return !("kind" in profile) && profile.name === name;
  });
}

function isRecord(value: unknown): value is Readonly<Record<string, unknown>> {
  return typeof value === "object" && value !== null;
}
