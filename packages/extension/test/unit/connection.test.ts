import { SystemScheduler } from "@vscode-homematic-yaml-programs/core";
import { afterEach, describe, expect, test, vi } from "vitest";
import { aConnection, aProfile, callAnswering, methodsCalled, rpcError, success } from "../support/ccuFakes";
import type { JsonRpcCallResult } from "@vscode-homematic-yaml-programs/core";

describe("Connection", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  test("a new connection is disconnected", () => {
    const { connection } = aConnection(callAnswering());

    expect(connection.state).toStrictEqual({ kind: "disconnected" });
  });

  test("a successful login changes the state to connecting, then to connected", async () => {
    const { connection, dependencies } = aConnection(callAnswering(success("abc")));

    await connection.connect(aProfile(), "secret");

    expect(vi.mocked(dependencies.onStateChange).mock.calls.map(([state]) => state.kind)).toStrictEqual([
      "connecting",
      "connected",
    ]);
  });

  test("a refused login returns refused and changes the state back to disconnected", async () => {
    const { connection } = aConnection(callAnswering(rpcError(501, "invalid credentials")));

    const result = await connection.connect(aProfile(), "wrong");

    expect([result, connection.state]).toStrictEqual([
      { kind: "refused", message: "invalid credentials" },
      { kind: "disconnected" },
    ]);
  });

  test("connecting while connected returns busy with the connected profile", async () => {
    const { connection } = aConnection(callAnswering(success("abc")));
    await connection.connect(aProfile(), "secret");

    const result = await connection.connect(aProfile({ name: "Garden" }), "secret");

    expect(result).toStrictEqual({ kind: "busy", profile: aProfile() });
  });

  test("disconnecting logs out and changes the state to disconnected", async () => {
    const call = callAnswering(success("abc"));
    const { connection } = aConnection(call);
    await connection.connect(aProfile(), "secret");

    const result = await connection.disconnect();

    expect([result, connection.state, methodsCalled(call)]).toStrictEqual([
      { kind: "loggedOut" },
      { kind: "disconnected" },
      ["Session.login", "Session.logout"],
    ]);
  });

  test("disconnecting while disconnected calls nothing", async () => {
    const call = callAnswering();
    const { connection } = aConnection(call);

    const result = await connection.disconnect();

    expect([result, methodsCalled(call)]).toStrictEqual([{ kind: "loggedOut" }, []]);
  });

  test("disconnecting while connecting logs out once the login is done", async () => {
    const { promise: login, resolve: answerLogin } = Promise.withResolvers<JsonRpcCallResult>();
    const call = callAnswering();
    call.mockReturnValueOnce(login);
    const { connection } = aConnection(call);
    const connecting = connection.connect(aProfile(), "secret");

    const disconnecting = connection.disconnect();
    answerLogin(success("abc"));
    await connecting;

    expect([await disconnecting, connection.state, methodsCalled(call)]).toStrictEqual([
      { kind: "loggedOut" },
      { kind: "disconnected" },
      ["Session.login", "Session.logout"],
    ]);
  });

  test("a lost session changes the state to disconnected and reports the loss", async () => {
    vi.useFakeTimers();
    const call = callAnswering(success("abc"), { kind: "rpcError", code: 400, message: "access denied" });
    const { connection, dependencies } = aConnection(call, { scheduler: new SystemScheduler() });
    await connection.connect(aProfile(), "secret");

    await vi.advanceTimersToNextTimerAsync();

    expect([connection.state, vi.mocked(dependencies.onSessionLost).mock.calls]).toStrictEqual([
      { kind: "disconnected" },
      [[aProfile(), { kind: "rpcError", code: 400, message: "access denied" }]],
    ]);
  });
});
