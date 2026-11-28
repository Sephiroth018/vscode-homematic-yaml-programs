import { describe, expect, test, vi } from "vitest";
import { addProfile, editProfile, editProfilesJson, removeProfile, showProfiles } from "../../src/profileCommands";
import { passwordKey } from "../../src/profiles";
import { aConnection, aProfile, callAnswering, methodsCalled, success } from "../support/ccuFakes";
import { commands, window, workspace } from "../support/vscodeMock";
import type { Mock } from "vitest";
import type { SecretStorage } from "vscode";
import type { CommandContext } from "../../src/commands";
import type { CallMock } from "../support/ccuFakes";

vi.mock("vscode", () => import("../support/vscodeMock"));

const HOME_ENTRY = { name: "Home", url: "https://ccu.local", username: "Admin" };
const GARDEN_ENTRY = { name: "Garden", url: "https://garden.local", username: "Admin" };

/** Returns the configuration's mocked update, with the entries in the user settings. */
function givenProfiles(...entries: readonly unknown[]): Mock {
  const update = vi.fn();
  workspace.getConfiguration.mockReturnValue({
    get: () => entries,
    inspect: () => ({ key: "profiles", globalValue: entries }),
    update,
  });
  return update;
}

function aCommandContext(call: CallMock = callAnswering()): CommandContext {
  return {
    connection: aConnection(call).connection,
    secrets: {
      get: vi.fn<SecretStorage["get"]>().mockResolvedValue("secret"),
      store: vi.fn<SecretStorage["store"]>(),
      delete: vi.fn<SecretStorage["delete"]>(),
    },
  };
}

function givenInputs(...inputs: readonly string[]): void {
  inputs.forEach((input) => window.showInputBox.mockResolvedValueOnce(input));
}

describe("addProfile", () => {
  test("the profile asked for is added to the setting", async () => {
    const update = givenProfiles(HOME_ENTRY);
    givenInputs("Garden", "http://garden.local", "Admin");

    await addProfile(aCommandContext());

    expect(update).toHaveBeenCalledWith(
      "profiles",
      [HOME_ENTRY, { ...GARDEN_ENTRY, url: "http://garden.local" }],
      expect.anything(),
    );
  });

  test("cancelling adds nothing", async () => {
    const update = givenProfiles();

    await addProfile(aCommandContext());

    expect(update).not.toHaveBeenCalled();
  });

  test("choosing to connect connects to the profile added", async () => {
    givenProfiles();
    givenInputs("Home", "http://ccu.local", "Admin");
    window.showInformationMessage.mockResolvedValue("Connect");
    const context = aCommandContext(callAnswering(success("abc")));

    await addProfile(context);

    expect(context.connection.state).toMatchObject({ kind: "connected", profile: { name: "Home" } });
  });
});

describe("editProfile", () => {
  test("the profile is replaced by its new values", async () => {
    const update = givenProfiles(HOME_ENTRY, GARDEN_ENTRY);
    givenInputs("Renamed", "http://ccu.local", "Admin");

    await editProfile(aCommandContext(), aProfile());

    expect(update).toHaveBeenCalledWith(
      "profiles",
      [{ ...HOME_ENTRY, name: "Renamed", url: "http://ccu.local" }, GARDEN_ENTRY],
      expect.anything(),
    );
  });

  test("the only profile is edited without asking for it", async () => {
    const update = givenProfiles(HOME_ENTRY);
    givenInputs("Renamed", "http://ccu.local", "Admin");

    await editProfile(aCommandContext());

    expect(update).toHaveBeenCalledOnce();
  });

  test("without profiles nothing is asked for", async () => {
    givenProfiles();

    await editProfile(aCommandContext());

    expect(window.showInputBox).not.toHaveBeenCalled();
  });

  test("cancelling changes nothing", async () => {
    const update = givenProfiles(HOME_ENTRY);

    await editProfile(aCommandContext(), aProfile());

    expect(update).not.toHaveBeenCalled();
  });

  test("a new URL deletes the password of the old one", async () => {
    givenProfiles(HOME_ENTRY);
    givenInputs("Home", "http://other.local", "Admin");
    const context = aCommandContext();

    await editProfile(context, aProfile());

    expect(context.secrets.delete).toHaveBeenCalledWith(passwordKey(aProfile()));
  });

  test("a new URL keeps the old one's password when another profile logs in with it", async () => {
    givenProfiles(HOME_ENTRY, { ...HOME_ENTRY, name: "Copy" });
    givenInputs("Home", "http://other.local", "Admin");
    const context = aCommandContext();

    await editProfile(context, aProfile());

    expect(context.secrets.delete).not.toHaveBeenCalled();
  });

  test("a new name keeps the password", async () => {
    givenProfiles(HOME_ENTRY);
    givenInputs("Renamed", "https://ccu.local", "Admin");
    window.showQuickPick.mockImplementation((choices: readonly unknown[]) => Promise.resolve(choices[0]));
    const context = aCommandContext();

    await editProfile(context, aProfile());

    expect(context.secrets.delete).not.toHaveBeenCalled();
  });
});

describe("removeProfile", () => {
  test("confirming removes the profile and its password", async () => {
    const update = givenProfiles(HOME_ENTRY, GARDEN_ENTRY);
    window.showWarningMessage.mockResolvedValue("Remove");
    const context = aCommandContext();

    await removeProfile(context, aProfile());

    expect([update.mock.calls, vi.mocked(context.secrets.delete).mock.calls]).toStrictEqual([
      [["profiles", [GARDEN_ENTRY], expect.anything()]],
      [[passwordKey(aProfile())]],
    ]);
  });

  test("without profiles nothing is asked", async () => {
    givenProfiles();

    await removeProfile(aCommandContext());

    expect(window.showWarningMessage).not.toHaveBeenCalled();
  });

  test("cancelling keeps the profile", async () => {
    const update = givenProfiles(HOME_ENTRY);

    await removeProfile(aCommandContext());

    expect(update).not.toHaveBeenCalled();
  });

  test("the profile connected to is disconnected first", async () => {
    givenProfiles(HOME_ENTRY);
    window.showWarningMessage.mockResolvedValue("Remove");
    const call = callAnswering(success("abc"));
    const context = aCommandContext(call);
    await context.connection.connect(aProfile(), "secret");

    await removeProfile(context, aProfile());

    expect([context.connection.state.kind, methodsCalled(call)]).toStrictEqual([
      "disconnected",
      ["Session.login", "Session.logout"],
    ]);
  });

  test("a password another profile logs in with stays", async () => {
    givenProfiles(HOME_ENTRY, { ...HOME_ENTRY, name: "Copy" });
    window.showWarningMessage.mockResolvedValue("Remove");
    const context = aCommandContext();

    await removeProfile(context, aProfile());

    expect(context.secrets.delete).not.toHaveBeenCalled();
  });
});

describe("showProfiles", () => {
  test("the profiles view is focused", async () => {
    await showProfiles();

    expect(commands.executeCommand).toHaveBeenCalledWith("homematicYamlPrograms.profiles.focus");
  });
});

describe("editProfilesJson", () => {
  test("the settings.json is opened at the profiles setting", async () => {
    await editProfilesJson();

    expect(commands.executeCommand).toHaveBeenCalledWith("workbench.action.openSettingsJson", {
      revealSetting: { key: "homematicYamlPrograms.profiles", edit: true },
    });
  });
});
