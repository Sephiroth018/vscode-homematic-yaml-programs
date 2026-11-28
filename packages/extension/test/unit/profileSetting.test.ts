import { describe, expect, test, vi } from "vitest";
import { updateProfileSetting } from "../../src/profileSetting";
import { ConfigurationTarget, workspace } from "../support/vscodeMock";

vi.mock("vscode", () => import("../support/vscodeMock"));

const HOME_ENTRY = { name: "Home", url: "https://ccu.local", username: "Admin" };

/** Returns the configuration's mocked update, with the setting's values in the user and the workspace settings. */
function givenSettingValues(values: { readonly globalValue?: unknown; readonly workspaceValue?: unknown }) {
  const update = vi.fn();
  workspace.getConfiguration.mockReturnValue({ inspect: () => ({ key: "profiles", ...values }), update });
  return update;
}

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
