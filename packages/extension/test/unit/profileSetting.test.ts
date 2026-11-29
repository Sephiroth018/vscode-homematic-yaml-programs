import { describe, expect, test, vi } from "vitest";
import { updateProfileSetting } from "../../src/profileSetting";
import { HOME_ENTRY } from "../support/ccuFakes";
import { givenSettingValues } from "../support/vscodeAnswers";
import { ConfigurationTarget } from "../support/vscodeMock";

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
