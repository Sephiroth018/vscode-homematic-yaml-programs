import { describe, expect, test, vi } from "vitest";
import { connectToCcu, describeFailure, disconnectFromCcu, forgetPassword } from "../../src/commands";
import { passwordKey } from "../../src/profiles";
import {
  aCommandContext,
  aProfile,
  callAnswering,
  HOME_ENTRY,
  methodsCalled,
  rpcError,
  success,
} from "../support/ccuFakes";
import { givenProfiles } from "../support/vscodeAnswers";
import { commands, window } from "../support/vscodeMock";
import type { JsonRpcCallResult } from "@vscode-homematic-yaml-programs/core";
import type { Mock } from "vitest";

vi.mock("vscode", () => import("../support/vscodeMock"));

const CERTIFICATE_REJECTED = { kind: "certificateRejected", message: "self-signed certificate" } as const;
const ENTER_PASSWORD = { title: "Enter Password", kind: "enterPassword" } as const;
const FORGET_PASSWORD = { title: "Forget Password", kind: "forgetPassword" } as const;

describe("connectToCcu", () => {
  test("without profiles offers to add one", async () => {
    givenProfiles();
    window.showInformationMessage.mockResolvedValue("Add Profile");

    await connectToCcu(aCommandContext(callAnswering()));

    expect(commands.executeCommand).toHaveBeenCalledWith("homematicYamlPrograms.addProfile");
  });

  test("without profiles and the offer dismissed runs nothing", async () => {
    givenProfiles();

    await connectToCcu(aCommandContext(callAnswering()));

    expect(commands.executeCommand).not.toHaveBeenCalled();
  });

  test("invalid profiles are reported", async () => {
    givenProfiles("Home", HOME_ENTRY);

    await connectToCcu(aCommandContext(callAnswering(success("abc")), "secret"));

    expect(window.showWarningMessage).toHaveBeenCalledWith("Some CCU profiles are left out: entry 1 is not an object.");
  });

  test("the only profile with a stored password connects without asking", async () => {
    givenProfiles(HOME_ENTRY);
    const context = aCommandContext(callAnswering(success("abc")), "secret");

    await connectToCcu(context);

    expect([context.connection.state.kind, window.showInputBox.mock.calls.length]).toStrictEqual(["connected", 0]);
  });

  test("a profile without a stored password asks for it and stores it after the login", async () => {
    givenProfiles(HOME_ENTRY);
    window.showInputBox.mockResolvedValue("typed");
    const context = aCommandContext(callAnswering(success("abc")));

    await connectToCcu(context);

    expect(context.secrets.store).toHaveBeenCalledWith(passwordKey(aProfile()), "typed");
  });

  test("cancelling the password calls nothing", async () => {
    givenProfiles(HOME_ENTRY);
    const call = callAnswering();

    await connectToCcu(aCommandContext(call));

    expect(call).not.toHaveBeenCalled();
  });

  test("several profiles connect to the one picked", async () => {
    givenProfiles(HOME_ENTRY, { ...HOME_ENTRY, name: "Garden", url: "https://garden.local" });
    window.showQuickPick.mockImplementation((items: readonly { readonly label: string }[]) =>
      Promise.resolve(items.find(({ label }) => label === "Garden")),
    );
    const context = aCommandContext(callAnswering(success("abc")), "secret");

    await connectToCcu(context);

    expect(context.connection.state).toMatchObject({ kind: "connected", profile: { name: "Garden" } });
  });

  test("a given profile connects without asking for one", async () => {
    givenProfiles(HOME_ENTRY, { ...HOME_ENTRY, name: "Garden" });
    const context = aCommandContext(callAnswering(success("abc")), "secret");

    await connectToCcu(context, aProfile({ name: "Garden" }));

    expect([context.connection.state, window.showQuickPick.mock.calls.length]).toMatchObject([
      { kind: "connected", profile: { name: "Garden" } },
      0,
    ]);
  });

  test("cancelling the pick of several profiles calls nothing", async () => {
    givenProfiles(HOME_ENTRY, { ...HOME_ENTRY, name: "Garden" });
    const call = callAnswering();

    await connectToCcu(aCommandContext(call, "secret"));

    expect(call).not.toHaveBeenCalled();
  });

  test("a refused login keeps the stored password and offers to enter or forget it", async () => {
    givenProfiles(HOME_ENTRY);
    const context = aCommandContext(callAnswering(rpcError(501, "invalid credentials")), "old");

    await connectToCcu(context);

    expect([vi.mocked(context.secrets.delete).mock.calls, window.showErrorMessage.mock.calls]).toStrictEqual([
      [],
      [["Home refused the login: invalid credentials.", ENTER_PASSWORD, FORGET_PASSWORD]],
    ]);
  });

  test("entering the password after a refusal connects and stores it", async () => {
    givenProfiles(HOME_ENTRY);
    window.showErrorMessage.mockResolvedValueOnce(ENTER_PASSWORD);
    window.showInputBox.mockResolvedValue("new");
    const context = aCommandContext(callAnswering(rpcError(501, "invalid credentials"), success("abc")), "old");

    await connectToCcu(context);

    expect([context.connection.state.kind, vi.mocked(context.secrets.store).mock.calls]).toStrictEqual([
      "connected",
      [[passwordKey(aProfile()), "new"]],
    ]);
  });

  test("cancelling the password entered after a refusal calls nothing more", async () => {
    givenProfiles(HOME_ENTRY);
    window.showErrorMessage.mockResolvedValueOnce(ENTER_PASSWORD);
    const call = callAnswering(rpcError(501, "invalid credentials"));

    await connectToCcu(aCommandContext(call, "old"));

    expect(call).toHaveBeenCalledOnce();
  });

  test("forgetting the password after a refusal deletes it", async () => {
    givenProfiles(HOME_ENTRY);
    window.showErrorMessage.mockResolvedValueOnce(FORGET_PASSWORD);
    const context = aCommandContext(callAnswering(rpcError(501, "invalid credentials")), "old");

    await connectToCcu(context);

    expect(context.secrets.delete).toHaveBeenCalledWith(passwordKey(aProfile()));
  });

  test("a rejected certificate offers to accept it", async () => {
    givenProfiles(HOME_ENTRY);

    await connectToCcu(aCommandContext(callAnswering(CERTIFICATE_REJECTED), "secret"));

    expect(window.showErrorMessage).toHaveBeenCalledWith(
      expect.stringMatching(/^Connecting to Home failed\. The CCU's certificate isn't trusted/),
      "Accept Self-Signed Certificate",
    );
  });

  test("accepting the certificate after its rejection changes the profile and connects", async () => {
    const update = givenProfiles(HOME_ENTRY);
    window.showErrorMessage.mockResolvedValueOnce("Accept Self-Signed Certificate");
    const context = aCommandContext(callAnswering(CERTIFICATE_REJECTED, success("abc")), "secret");

    await connectToCcu(context);

    expect([update.mock.calls, context.connection.state]).toMatchObject([
      [["profiles", [{ ...HOME_ENTRY, acceptsSelfSignedCertificate: true }], expect.anything()]],
      { kind: "connected", profile: { acceptsSelfSignedCertificate: true } },
    ]);
  });

  test("dismissing the offer to accept the certificate changes nothing", async () => {
    const update = givenProfiles(HOME_ENTRY);
    const call = callAnswering(CERTIFICATE_REJECTED);

    await connectToCcu(aCommandContext(call, "secret"));

    expect([update.mock.calls, call.mock.calls.length]).toStrictEqual([[], 1]);
  });

  test.each([
    ["Enter Password", ENTER_PASSWORD, rpcError(501, "invalid credentials")],
    ["Forget Password", FORGET_PASSWORD, rpcError(501, "invalid credentials")],
    ["Accept Self-Signed Certificate", "Accept Self-Signed Certificate", CERTIFICATE_REJECTED],
  ] as const)("choosing %s after the profile changed reports it and does nothing", async (_title, choice, failure) => {
    givenProfiles(HOME_ENTRY);
    let changedSettingUpdate: Mock | undefined;
    window.showErrorMessage.mockImplementationOnce(() => {
      changedSettingUpdate = givenProfiles({ ...HOME_ENTRY, username: "Other" });
      return Promise.resolve(choice);
    });
    const context = aCommandContext(callAnswering(failure), "old");

    await connectToCcu(context);

    expect([
      window.showWarningMessage.mock.calls,
      window.showInputBox.mock.calls.length,
      vi.mocked(context.secrets.delete).mock.calls.length,
      changedSettingUpdate?.mock.calls.length,
    ]).toStrictEqual([[["The CCU profile Home changed in the meantime, so nothing was done."]], 0, 0, 0]);
  });

  test("a failed login reports why", async () => {
    givenProfiles(HOME_ENTRY);

    await connectToCcu(aCommandContext(callAnswering({ kind: "unreachable", message: "refused" }), "secret"));

    expect(window.showErrorMessage).toHaveBeenCalledWith(
      "Connecting to Home failed. The CCU can't be reached (refused).",
    );
  });

  test("connecting while connecting reports it and calls nothing more", async () => {
    givenProfiles(HOME_ENTRY);
    const { promise: login, resolve: answerLogin } = Promise.withResolvers<JsonRpcCallResult>();
    const call = callAnswering();
    call.mockReturnValueOnce(login);
    const context = aCommandContext(call, "secret");
    const first = connectToCcu(context);
    await vi.waitFor(() => {
      expect(call).toHaveBeenCalled();
    });

    await connectToCcu(context);
    answerLogin(success("abc"));
    await first;

    expect([window.showInformationMessage.mock.calls, call.mock.calls.length]).toStrictEqual([
      [["Already connecting to Home."]],
      1,
    ]);
  });

  test("a connect that another overtook while asking for the password reports it", async () => {
    givenProfiles(HOME_ENTRY);
    const { promise: firstPassword, resolve: typeFirstPassword } = Promise.withResolvers<string>();
    window.showInputBox.mockReturnValueOnce(firstPassword).mockResolvedValueOnce("typed");
    const context = aCommandContext(callAnswering(success("abc")));
    const first = connectToCcu(context);
    await vi.waitFor(() => {
      expect(window.showInputBox).toHaveBeenCalledOnce();
    });
    await connectToCcu(context);

    typeFirstPassword("typed");
    await first;

    expect(window.showInformationMessage).toHaveBeenCalledWith("Already connected or connecting to Home.");
  });

  test("cancelling the password while connected keeps the connection", async () => {
    givenProfiles(HOME_ENTRY);
    window.showInputBox.mockResolvedValueOnce("typed");
    const call = callAnswering(success("abc"));
    const context = aCommandContext(call);
    await connectToCcu(context);

    await connectToCcu(context);

    expect([context.connection.state.kind, methodsCalled(call)]).toStrictEqual(["connected", ["Session.login"]]);
  });

  test("connecting while connected logs out first", async () => {
    givenProfiles(HOME_ENTRY);
    const call = callAnswering(success("abc"), success(true), success("def"));
    const context = aCommandContext(call, "secret");
    await connectToCcu(context);

    await connectToCcu(context);

    expect(methodsCalled(call)).toStrictEqual(["Session.login", "Session.logout", "Session.login"]);
  });
});

describe("disconnectFromCcu", () => {
  test("a connection logs out", async () => {
    givenProfiles(HOME_ENTRY);
    const call = callAnswering(success("abc"), success(true));
    const context = aCommandContext(call, "secret");
    await connectToCcu(context);

    await disconnectFromCcu(context);

    expect([context.connection.state.kind, methodsCalled(call)]).toStrictEqual([
      "disconnected",
      ["Session.login", "Session.logout"],
    ]);
  });

  test("a failed logout reports why", async () => {
    givenProfiles(HOME_ENTRY);
    const context = aCommandContext(callAnswering(success("abc"), rpcError(400, "access denied")), "secret");
    await connectToCcu(context);

    await disconnectFromCcu(context);

    expect(window.showWarningMessage).toHaveBeenCalledWith(
      "Logging out of Home failed. The CCU returned error 400 (access denied). The CCU ends the session after 15 minutes.",
    );
  });

  test("no connection calls nothing", async () => {
    const call = callAnswering();

    await disconnectFromCcu(aCommandContext(call));

    expect(call).not.toHaveBeenCalled();
  });
});

describe("forgetPassword", () => {
  test("the profile's stored password is deleted", async () => {
    givenProfiles(HOME_ENTRY);
    const context = aCommandContext(callAnswering(), "secret");

    await forgetPassword(context);

    expect(context.secrets.delete).toHaveBeenCalledWith(passwordKey(aProfile()));
  });

  test("a given profile's stored password is deleted", async () => {
    const context = aCommandContext(callAnswering(), "secret");
    const garden = aProfile({ name: "Garden", url: "https://garden.local" });

    await forgetPassword(context, garden);

    expect(context.secrets.delete).toHaveBeenCalledWith(passwordKey(garden));
  });

  test("without profiles nothing is deleted", async () => {
    givenProfiles();
    const context = aCommandContext(callAnswering(), "secret");

    await forgetPassword(context);

    expect(context.secrets.delete).not.toHaveBeenCalled();
  });
});

describe("describeFailure", () => {
  test.each([
    { failure: { kind: "unreachable", message: "timed out" }, description: "The CCU can't be reached (timed out)." },
    {
      failure: { kind: "certificateRejected", message: "self-signed certificate" },
      description:
        "The CCU's certificate isn't trusted (self-signed certificate). " +
        "If the CCU uses a certificate it signed itself, its profile can accept it, which accepts any certificate for this CCU.",
    },
    {
      failure: { kind: "rpcError", code: 503, message: "service not available" },
      description: "The CCU returned error 503 (service not available).",
    },
    {
      failure: { kind: "invalidResponse", message: "HTTP status 500" },
      description: "The CCU's answer is no JSON-RPC response (HTTP status 500).",
    },
  ] as const)("$failure.kind returns a description", ({ failure, description }) => {
    expect(describeFailure(failure)).toBe(description);
  });
});
