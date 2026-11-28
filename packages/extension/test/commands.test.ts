import { describe, expect, test, vi } from "vitest";
import { connectToCcu, describeFailure, disconnectFromCcu, forgetPassword } from "../src/commands";
import { passwordKey } from "../src/profiles";
import { aConnection, aProfile, errorAnswer, resultAnswer } from "./support/ccuFakes";
import { commands, window, workspace } from "./support/vscodeMock";
import type { HttpPostResult, HttpTransport } from "@vscode-homematic-yaml-programs/core";
import type { SecretStorage } from "vscode";
import type { CommandContext } from "../src/commands";
import type { PostMock } from "./support/ccuFakes";

vi.mock("vscode", () => import("./support/vscodeMock"));

const PROFILE_ENTRY = { name: "Home", url: "https://ccu.local", username: "Admin" };

function givenProfiles(setting: unknown): void {
  workspace.getConfiguration.mockReturnValue({ get: () => setting });
}

function aCommandContext(post: PostMock, storedPassword?: string): CommandContext {
  return {
    connection: aConnection(post).connection,
    secrets: {
      get: vi.fn<SecretStorage["get"]>().mockResolvedValue(storedPassword),
      store: vi.fn<SecretStorage["store"]>(),
      delete: vi.fn<SecretStorage["delete"]>(),
    },
  };
}

function answering(...answers: readonly HttpPostResult[]): PostMock {
  return answers.reduce(
    (post, answer) => post.mockResolvedValueOnce(answer),
    vi.fn<HttpTransport["post"]>().mockResolvedValue(resultAnswer(true)),
  );
}

function methodsCalled(post: PostMock): readonly string[] {
  return post.mock.calls.map(([, body]) => /"method":"([^"]+)"/.exec(body)?.[1] ?? "");
}

describe("connectToCcu", () => {
  test("without profiles offers to open the settings", async () => {
    givenProfiles([]);
    window.showInformationMessage.mockResolvedValue("Open Settings");

    await connectToCcu(aCommandContext(answering()));

    expect(commands.executeCommand).toHaveBeenCalledWith(
      "workbench.action.openSettings",
      "homematicYamlPrograms.profiles",
    );
  });

  test("without profiles and the offer dismissed opens nothing", async () => {
    givenProfiles([]);

    await connectToCcu(aCommandContext(answering()));

    expect(commands.executeCommand).not.toHaveBeenCalled();
  });

  test("invalid profiles are reported", async () => {
    givenProfiles(["Home", PROFILE_ENTRY]);

    await connectToCcu(aCommandContext(answering(resultAnswer("abc")), "secret"));

    expect(window.showWarningMessage).toHaveBeenCalledWith("Some CCU profiles are left out: entry 1 is not an object.");
  });

  test("the only profile with a stored password connects without asking", async () => {
    givenProfiles([PROFILE_ENTRY]);
    const context = aCommandContext(answering(resultAnswer("abc")), "secret");

    await connectToCcu(context);

    expect([context.connection.state.kind, window.showInputBox.mock.calls.length]).toStrictEqual(["connected", 0]);
  });

  test("a profile without a stored password asks for it and stores it after the login", async () => {
    givenProfiles([PROFILE_ENTRY]);
    window.showInputBox.mockResolvedValue("typed");
    const context = aCommandContext(answering(resultAnswer("abc")));

    await connectToCcu(context);

    expect(context.secrets.store).toHaveBeenCalledWith(passwordKey(aProfile()), "typed");
  });

  test("cancelling the password calls nothing", async () => {
    givenProfiles([PROFILE_ENTRY]);
    const post = answering();

    await connectToCcu(aCommandContext(post));

    expect(post).not.toHaveBeenCalled();
  });

  test("several profiles connect to the one picked", async () => {
    givenProfiles([PROFILE_ENTRY, { ...PROFILE_ENTRY, name: "Garden", url: "https://garden.local" }]);
    window.showQuickPick.mockImplementation((items: readonly { readonly label: string }[]) =>
      Promise.resolve(items.find(({ label }) => label === "Garden")),
    );
    const context = aCommandContext(answering(resultAnswer("abc")), "secret");

    await connectToCcu(context);

    expect(context.connection.state).toMatchObject({ kind: "connected", profile: { name: "Garden" } });
  });

  test("cancelling the pick of several profiles calls nothing", async () => {
    givenProfiles([PROFILE_ENTRY, { ...PROFILE_ENTRY, name: "Garden" }]);
    const post = answering();

    await connectToCcu(aCommandContext(post, "secret"));

    expect(post).not.toHaveBeenCalled();
  });

  test("a refused login deletes the stored password and reports the refusal", async () => {
    givenProfiles([PROFILE_ENTRY]);
    const context = aCommandContext(answering(errorAnswer(501, "invalid credentials")), "old");

    await connectToCcu(context);

    expect([vi.mocked(context.secrets.delete).mock.calls, window.showErrorMessage.mock.calls]).toStrictEqual([
      [[passwordKey(aProfile())]],
      [["Home refused the login: invalid credentials."]],
    ]);
  });

  test("a failed login reports why", async () => {
    givenProfiles([PROFILE_ENTRY]);

    await connectToCcu(aCommandContext(answering({ kind: "unreachable", message: "refused" }), "secret"));

    expect(window.showErrorMessage).toHaveBeenCalledWith(
      "Connecting to Home failed: the CCU can't be reached (refused).",
    );
  });

  test("connecting while connecting reports it and calls nothing more", async () => {
    givenProfiles([PROFILE_ENTRY]);
    const { promise: login, resolve: answerLogin } = Promise.withResolvers<HttpPostResult>();
    const post = vi.fn<HttpTransport["post"]>().mockReturnValueOnce(login);
    const context = aCommandContext(post, "secret");
    const first = connectToCcu(context);
    await vi.waitFor(() => {
      expect(post).toHaveBeenCalled();
    });

    await connectToCcu(context);
    answerLogin(resultAnswer("abc"));
    await first;

    expect([window.showInformationMessage.mock.calls, post.mock.calls.length]).toStrictEqual([
      [["Already connecting to Home."]],
      1,
    ]);
  });

  test("connecting while connected logs out first", async () => {
    givenProfiles([PROFILE_ENTRY]);
    const post = answering(resultAnswer("abc"), resultAnswer(true), resultAnswer("def"));
    const context = aCommandContext(post, "secret");
    await connectToCcu(context);

    await connectToCcu(context);

    expect(methodsCalled(post)).toStrictEqual(["Session.login", "Session.logout", "Session.login"]);
  });
});

describe("disconnectFromCcu", () => {
  test("a connection logs out", async () => {
    givenProfiles([PROFILE_ENTRY]);
    const post = answering(resultAnswer("abc"), resultAnswer(true));
    const context = aCommandContext(post, "secret");
    await connectToCcu(context);

    await disconnectFromCcu(context);

    expect([context.connection.state.kind, methodsCalled(post)]).toStrictEqual([
      "disconnected",
      ["Session.login", "Session.logout"],
    ]);
  });

  test("a failed logout reports why", async () => {
    givenProfiles([PROFILE_ENTRY]);
    const context = aCommandContext(answering(resultAnswer("abc"), errorAnswer(400, "access denied")), "secret");
    await connectToCcu(context);

    await disconnectFromCcu(context);

    expect(window.showWarningMessage).toHaveBeenCalledWith(
      "Logging out of Home failed: the CCU returned error 400 (access denied). The CCU ends the session after 15 minutes.",
    );
  });

  test("no connection calls nothing", async () => {
    const post = answering();

    await disconnectFromCcu(aCommandContext(post));

    expect(post).not.toHaveBeenCalled();
  });
});

describe("forgetPassword", () => {
  test("the profile's stored password is deleted", async () => {
    givenProfiles([PROFILE_ENTRY]);
    const context = aCommandContext(answering(), "secret");

    await forgetPassword(context);

    expect(context.secrets.delete).toHaveBeenCalledWith(passwordKey(aProfile()));
  });

  test("without profiles nothing is deleted", async () => {
    givenProfiles([]);
    const context = aCommandContext(answering(), "secret");

    await forgetPassword(context);

    expect(context.secrets.delete).not.toHaveBeenCalled();
  });
});

describe("describeFailure", () => {
  test.each([
    { failure: { kind: "unreachable", message: "timed out" }, description: "the CCU can't be reached (timed out)" },
    {
      failure: { kind: "certificateRejected", message: "self-signed certificate" },
      description:
        "the CCU's certificate isn't trusted (self-signed certificate); " +
        "if the CCU uses a certificate it signed itself, set acceptsSelfSignedCertificate in the profile",
    },
    {
      failure: { kind: "rpcError", error: { name: "JSONRPCError", code: 503, message: "service not available" } },
      description: "the CCU returned error 503 (service not available)",
    },
    {
      failure: { kind: "invalidResponse", message: "HTTP status 500" },
      description: "the CCU's answer is no JSON-RPC response (HTTP status 500)",
    },
  ] as const)("$failure.kind returns a description", ({ failure, description }) => {
    expect(describeFailure(failure)).toBe(description);
  });
});
