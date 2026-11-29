import { describe, expect, test, vi } from "vitest";
import { pickProfile, updateProfileSetting } from "../../src/profileSetting";
import { HOME_ENTRY } from "../support/ccuFakes";
import { givenProfiles, givenSettingValues } from "../support/vscodeAnswers";
import { ConfigurationTarget, window, workspace } from "../support/vscodeMock";

vi.mock("vscode", () => import("../support/vscodeMock"));

describe("updateProfileSetting", () => {
  test("a setting in the workspace settings is changed there", async () => {
    const update = givenSettingValues({ globalValue: [], workspaceValue: [HOME_ENTRY] });

    await updateProfileSetting((setting) => [setting]);

    expect(update).toHaveBeenCalledWith("profiles", [[HOME_ENTRY]], ConfigurationTarget.Workspace);
  });

  test("a setting only in the user settings is changed there", async () => {
    const update = givenSettingValues({ globalValue: [HOME_ENTRY] });

    await updateProfileSetting((setting) => [setting]);

    expect(update).toHaveBeenCalledWith("profiles", [[HOME_ENTRY]], ConfigurationTarget.Global);
  });

  test("a setting set nowhere is added to the user settings", async () => {
    const update = givenSettingValues({});

    await updateProfileSetting((setting) => [setting]);

    expect(update).toHaveBeenCalledWith("profiles", [undefined], ConfigurationTarget.Global);
  });
});

describe("pickProfile", () => {
  test("a setting that is no list is reported", async () => {
    workspace.getConfiguration.mockReturnValue({ get: () => ({}) });

    await pickProfile("CCU to connect to");

    expect(window.showWarningMessage).toHaveBeenCalledWith(
      "Some CCU profiles are left out: the setting is not a list.",
    );
  });

  test.each([
    ["is no object", ["Home"], "entry 1 is not an object"],
    ["has no name", [{ ...HOME_ENTRY, name: "" }], "entry 1 has no name"],
    [
      "has no CCU URL",
      [{ ...HOME_ENTRY, url: "ccu.local" }],
      'entry 1 "Home" has no URL of the form http(s)://host[:port]',
    ],
    ["has no username", [{ ...HOME_ENTRY, username: "" }], 'entry 1 "Home" has no username'],
    [
      "has a certificate option that is no boolean",
      [{ ...HOME_ENTRY, acceptsSelfSignedCertificate: "yes" }],
      'entry 1 "Home" has an acceptsSelfSignedCertificate that is not true or false',
    ],
    ["repeats a name", [HOME_ENTRY, HOME_ENTRY], 'entry 2 repeats the name "Home"'],
  ])("an entry that %s is reported", async (_scenario, entries, problem) => {
    givenProfiles(...entries);

    await pickProfile("CCU to connect to");

    expect(window.showWarningMessage).toHaveBeenCalledWith(`Some CCU profiles are left out: ${problem}.`);
  });
});
