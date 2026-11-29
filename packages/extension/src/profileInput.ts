import { l10n, window } from "vscode";
import { CCU_URL_FORM, ccuOrigin } from "./profiles";
import type { Profile } from "./profiles";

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
  const url = await window.showInputBox({
    title,
    prompt: l10n.t("CCU address, e.g. {0}", "https://192.168.1.10"),
    value: current?.url ?? "",
    ignoreFocusOut: true,
    validateInput: (value) =>
      ccuOrigin(value) === undefined ? l10n.t("Enter an address of the form {0}.", CCU_URL_FORM) : undefined,
  });
  const origin = url === undefined ? undefined : ccuOrigin(url);
  if (origin === undefined) {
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
  const acceptsSelfSignedCertificate = origin.startsWith("https:")
    ? await askWhetherToAcceptSelfSignedCertificate(title, current)
    : false;
  return acceptsSelfSignedCertificate === undefined
    ? undefined
    : { name, url: origin, username, acceptsSelfSignedCertificate };
}

function nameProblem(value: string, otherNames: readonly string[]): string | undefined {
  if (value === "") {
    return l10n.t("Enter a name.");
  }
  return otherNames.includes(value) ? l10n.t('Profile "{0}" already exists.', value) : undefined;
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
  const picked = await window.showQuickPick(
    // The current choice comes first, so that Enter keeps it.
    current?.acceptsSelfSignedCertificate === true ? choices.toReversed() : choices,
    { title, placeHolder: l10n.t("Untrusted certificate"), ignoreFocusOut: true },
  );
  return picked?.accepts;
}
