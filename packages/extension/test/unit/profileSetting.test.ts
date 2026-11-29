import { describe, expect, test, vi } from "vitest";
import { pickProfile, updateProfileSetting } from "../../src/profileSetting";
import { HOME_ENTRY } from "../support/ccuFakes";
import { givenSettingValues } from "../support/vscodeAnswers";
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
  test.each([
    ["the setting is no list", {}, "the setting is not a list"],
    ["an entry is no object", ["Home"], "entry 1 is not an object"],
    ["an entry has no name", [{ ...HOME_ENTRY, name: "" }], "entry 1 has no name"],
    [
      "an entry has no CCU URL",
      [{ ...HOME_ENTRY, url: "ccu.local" }],
      'entry 1 "Home" has no URL of the form http(s)://host[:port]',
    ],
    ["an entry has no username", [{ ...HOME_ENTRY, username: "" }], 'entry 1 "Home" has no username'],
    [
      "an entry's certificate option is no boolean",
      [{ ...HOME_ENTRY, acceptsSelfSignedCertificate: "yes" }],
      'entry 1 "Home" has an acceptsSelfSignedCertificate that is not true or false',
    ],
    ["an entry repeats a name", [HOME_ENTRY, HOME_ENTRY], 'entry 2 repeats the name "Home"'],
  ])("when %s, the warning says so", async (_scenario, setting, problem) => {
    workspace.getConfiguration.mockReturnValue({ get: () => setting });

    await pickProfile("CCU to connect to");

    expect(window.showWarningMessage).toHaveBeenCalledWith(`Some CCU profiles are left out: ${problem}.`);
  });
});
