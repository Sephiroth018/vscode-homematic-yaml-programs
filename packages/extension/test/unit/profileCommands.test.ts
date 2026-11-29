import { describe, expect, test, vi } from "vitest";
import {
  addProfile,
  disconnectFromChangedProfile,
  editProfile,
  editProfilesJson,
  removeProfile,
  showProfiles,
} from "../../src/profileCommands";
import { passwordKey } from "../../src/profiles";
import { aCommandContext, aProfile, callAnswering, HOME_ENTRY, methodsCalled, success } from "../support/ccuFakes";
import { givenInputs, givenProfiles, givenSettingValues } from "../support/vscodeAnswers";
import { commands, window } from "../support/vscodeMock";

vi.mock("vscode", () => import("../support/vscodeMock"));

const GARDEN_ENTRY = { name: "Garden", url: "https://garden.local", username: "Admin" };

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

  test("while disconnected the profile added asks for its password, connects and stores it", async () => {
    givenProfiles();
    givenInputs("Home", "http://ccu.local", "Admin", "typed");
    const context = aCommandContext(callAnswering(success("abc")));

    await addProfile(context);

    expect([context.connection.state, vi.mocked(context.secrets.store).mock.calls]).toMatchObject([
      { kind: "connected", profile: { name: "Home" } },
      [[passwordKey(aProfile({ url: "http://ccu.local" })), "typed"]],
    ]);
  });

  test("while connected choosing to connect connects to the profile added", async () => {
    givenProfiles(GARDEN_ENTRY);
    givenInputs("Home", "http://ccu.local", "Admin");
    window.showInformationMessage.mockResolvedValue("Connect");
    const context = aCommandContext(callAnswering(success("abc"), success(true), success("def")), "secret");
    await context.connection.connect(aProfile({ name: "Garden" }), "secret");

    await addProfile(context);

    expect(context.connection.state).toMatchObject({ kind: "connected", profile: { name: "Home" } });
  });

  test("while connected dismissing the offer stays connected", async () => {
    givenProfiles(GARDEN_ENTRY);
    givenInputs("Home", "http://ccu.local", "Admin");
    const context = aCommandContext(callAnswering(success("abc")), "secret");
    await context.connection.connect(aProfile({ name: "Garden" }), "secret");

    await addProfile(context);

    expect([context.connection.state, window.showInformationMessage.mock.calls]).toMatchObject([
      { kind: "connected", profile: { name: "Garden" } },
      [["Added the CCU profile Home.", "Connect"]],
    ]);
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

  test("a given profile that the setting no longer has is reported and not asked for", async () => {
    givenProfiles(GARDEN_ENTRY);

    await editProfile(aCommandContext(), aProfile());

    expect([window.showWarningMessage.mock.calls, window.showInputBox.mock.calls]).toStrictEqual([
      [["There is no CCU profile named Home anymore."]],
      [],
    ]);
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

  test("a password another profile logs in with stays", async () => {
    givenProfiles(HOME_ENTRY, { ...HOME_ENTRY, name: "Copy" });
    window.showWarningMessage.mockResolvedValue("Remove");
    const context = aCommandContext();

    await removeProfile(context, aProfile());

    expect(context.secrets.delete).not.toHaveBeenCalled();
  });
});

describe("disconnectFromChangedProfile", () => {
  test("an unchanged profile stays connected", async () => {
    givenProfiles(GARDEN_ENTRY, HOME_ENTRY);
    const context = aCommandContext(callAnswering(success("abc")));
    await context.connection.connect(aProfile(), "secret");

    await disconnectFromChangedProfile(context);

    expect(context.connection.state.kind).toBe("connected");
  });

  test.each([
    { change: "renamed", entries: [{ ...HOME_ENTRY, name: "Office" }] },
    { change: "given another URL", entries: [{ ...HOME_ENTRY, url: "https://other.local" }] },
    { change: "given another username", entries: [{ ...HOME_ENTRY, username: "Other" }] },
    { change: "set to accept a certificate", entries: [{ ...HOME_ENTRY, acceptsSelfSignedCertificate: true }] },
    { change: "removed", entries: [GARDEN_ENTRY] },
  ])("the connected profile $change logs out and says so", async ({ entries }) => {
    givenProfiles(...entries);
    const call = callAnswering(success("abc"));
    const context = aCommandContext(call);
    await context.connection.connect(aProfile(), "secret");

    await disconnectFromChangedProfile(context);

    expect([methodsCalled(call), window.showInformationMessage.mock.calls]).toStrictEqual([
      ["Session.login", "Session.logout"],
      [["Disconnected from Home, as its profile changed."]],
    ]);
  });

  test("no connection calls nothing", async () => {
    givenProfiles();
    const call = callAnswering();

    await disconnectFromChangedProfile(aCommandContext(call));

    expect(call).not.toHaveBeenCalled();
  });
});

describe("showProfiles", () => {
  test("the profiles view is focused", async () => {
    await showProfiles();

    expect(commands.executeCommand).toHaveBeenCalledWith("homematicYamlPrograms.profiles.focus");
  });
});

describe("editProfilesJson", () => {
  test.each([
    ["only in the user settings", { globalValue: [HOME_ENTRY] }, "workbench.action.openSettingsJson"],
    ["set nowhere", {}, "workbench.action.openSettingsJson"],
    [
      "in the workspace settings",
      { globalValue: [], workspaceValue: [HOME_ENTRY] },
      "workbench.action.openWorkspaceSettingsFile",
    ],
  ])("a setting %s opens its settings.json at the setting", async (_scenario, values, command) => {
    givenSettingValues(values);

    await editProfilesJson();

    expect(commands.executeCommand).toHaveBeenCalledWith(command, {
      revealSetting: { key: "homematicYamlPrograms.profiles", edit: true },
    });
  });
});
