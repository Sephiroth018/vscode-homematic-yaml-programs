import { l10n, window } from "vscode";
import { ccuOrigin } from "./profiles";
import type { QuickPickItem, QuickPickOptions } from "vscode";
import type { Profile } from "./profiles";

/** The form of an address the address box accepts, for its message. */
const CCU_ADDRESS_FORM = "[http(s)://]host[:port]";

/**
 * Asks for a profile's values one at a time, starting from `current`'s when it's edited. Returns nothing when an input
 * is cancelled.
 */
export async function askForProfile(profiles: readonly Profile[], current?: Profile): Promise<Profile | undefined> {
  const title = current === undefined ? l10n.t("Add Profile") : l10n.t("Edit Profile {0}", current.name);
  const otherNames = profiles.map(({ name }) => name).filter((name) => name !== current?.name);
  const name = (
    await window.showInputBox({
      title,
      prompt: l10n.t("Profile name"),
      value: current?.name ?? "",
      ignoreFocusOut: true,
      validateInput: (value) => nameProblem(value.trim(), otherNames),
    })
  )?.trim();
  if (name === undefined) {
    return undefined;
  }
  const url = await askForCcuUrl(title, current);
  if (url === undefined) {
    return undefined;
  }
  const username = (
    await window.showInputBox({
      title,
      prompt: l10n.t("CCU username"),
      value: current?.username ?? "",
      ignoreFocusOut: true,
      validateInput: (value) => (value.trim() === "" ? l10n.t("Enter a username.") : undefined),
    })
  )?.trim();
  if (username === undefined) {
    return undefined;
  }
  const acceptsSelfSignedCertificate = url.startsWith("https:")
    ? await askWhetherToAcceptSelfSignedCertificate(title, current)
    : false;
  return acceptsSelfSignedCertificate === undefined ? undefined : { name, url, username, acceptsSelfSignedCertificate };
}

function nameProblem(value: string, otherNames: readonly string[]): string | undefined {
  if (value === "") {
    return l10n.t("Enter a name.");
  }
  return otherNames.includes(value) ? l10n.t('Profile "{0}" already exists.', value) : undefined;
}

/** Asks for the CCU's address, and for its protocol when the address has none, and returns the profile's URL. */
async function askForCcuUrl(title: string, current?: Profile): Promise<string | undefined> {
  const address = (
    await window.showInputBox({
      title,
      prompt: l10n.t("CCU address, e.g. {0}", "192.168.1.10"),
      // Without the protocol, so that it can be chosen anew.
      value: current === undefined ? "" : new URL(current.url).host,
      ignoreFocusOut: true,
      validateInput: (value) =>
        // Either protocol shows whether an address without one is valid.
        originOfAddress(value.trim(), "http") === undefined
          ? l10n.t("Enter an address of the form {0}.", CCU_ADDRESS_FORM)
          : undefined,
    })
  )?.trim();
  if (address === undefined) {
    return undefined;
  }
  if (hasProtocol(address)) {
    return ccuOrigin(address);
  }
  const protocol = await askForProtocol(title, current);
  return protocol === undefined ? undefined : originOfAddress(address, protocol);
}

/** Returns the address's origin, with `protocol` when it has none, or nothing unless it is a CCU's address. */
function originOfAddress(address: string, protocol: string): string | undefined {
  return ccuOrigin(hasProtocol(address) ? address : `${protocol}://${address}`);
}

// URL.parse can't tell: it reads the host of "ccu.local:8443" as a protocol.
function hasProtocol(address: string): boolean {
  return address.includes("://");
}

async function askForProtocol(title: string, current?: Profile): Promise<string | undefined> {
  const choices = [
    { label: "https", description: l10n.t("encrypted") },
    { label: "http", description: l10n.t("unencrypted") },
  ];
  const isHttpCurrent = current?.url.startsWith("http:") === true;
  const picked = await pickCurrentFirst(choices, isHttpCurrent, { title, placeHolder: l10n.t("Protocol") });
  return picked?.label;
}

async function askWhetherToAcceptSelfSignedCertificate(title: string, current?: Profile): Promise<boolean | undefined> {
  const choices = [
    { label: l10n.t("Reject"), description: l10n.t("requires a trusted certificate"), accepts: false },
    {
      label: l10n.t("Accept"),
      description: l10n.t("for a self-signed certificate"),
      detail: l10n.t("Accepts any certificate for this CCU; use only in a trusted network."),
      accepts: true,
    },
  ];
  const picked = await pickCurrentFirst(choices, current?.acceptsSelfSignedCertificate === true, {
    title,
    placeHolder: l10n.t("Untrusted certificate"),
  });
  return picked?.accepts;
}

/** Asks to pick one of two choices, listing the second one first when it's the current one, so that Enter keeps it. */
async function pickCurrentFirst<Choice extends QuickPickItem>(
  choices: readonly Choice[],
  isSecondCurrent: boolean,
  options: QuickPickOptions,
): Promise<Choice | undefined> {
  return window.showQuickPick(isSecondCurrent ? choices.toReversed() : choices, { ...options, ignoreFocusOut: true });
}
