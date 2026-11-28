import { systemScheduler } from "@vscode-homematic-yaml-programs/core";
import { afterEach, describe, expect, test, vi } from "vitest";
import { aConnection, aProfile, errorAnswer, resultAnswer } from "./support/ccuFakes";
import type { HttpPostResult, HttpTransport } from "@vscode-homematic-yaml-programs/core";

const RENEW_INTERVAL_MS = 300_000;

describe("Connection", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  test("a new connection is disconnected", () => {
    const { connection } = aConnection(vi.fn());

    expect(connection.state).toStrictEqual({ kind: "disconnected" });
  });

  test("a successful login changes the state to connecting, then to connected", async () => {
    const post = vi.fn<HttpTransport["post"]>().mockResolvedValue(resultAnswer("abc"));
    const { connection, dependencies } = aConnection(post);

    await connection.connect(aProfile(), "secret");

    expect(vi.mocked(dependencies.onStateChange).mock.calls.map(([state]) => state.kind)).toStrictEqual([
      "connecting",
      "connected",
    ]);
  });

  test("a refused login returns refused and changes the state back to disconnected", async () => {
    const post = vi.fn<HttpTransport["post"]>().mockResolvedValue(errorAnswer(501, "invalid credentials"));
    const { connection } = aConnection(post);

    const result = await connection.connect(aProfile(), "wrong");

    expect([result, connection.state]).toStrictEqual([
      { kind: "refused", message: "invalid credentials" },
      { kind: "disconnected" },
    ]);
  });

  test("connecting while connected is a bug", async () => {
    const post = vi.fn<HttpTransport["post"]>().mockResolvedValue(resultAnswer("abc"));
    const { connection } = aConnection(post);
    await connection.connect(aProfile(), "secret");

    await expect(connection.connect(aProfile(), "secret")).rejects.toThrow("connect called while connected");
  });

  test("disconnecting logs out and changes the state to disconnected", async () => {
    const post = vi.fn<HttpTransport["post"]>().mockResolvedValue(resultAnswer("abc"));
    const { connection } = aConnection(post);
    await connection.connect(aProfile(), "secret");

    const result = await connection.disconnect();

    expect([result, connection.state, post.mock.calls[1]?.[1]]).toStrictEqual([
      { kind: "loggedOut" },
      { kind: "disconnected" },
      expect.stringContaining('"method":"Session.logout"'),
    ]);
  });

  test("disconnecting while disconnected calls nothing", async () => {
    const post = vi.fn<HttpTransport["post"]>();
    const { connection } = aConnection(post);

    const result = await connection.disconnect();

    expect([result, post.mock.calls.length]).toStrictEqual([{ kind: "loggedOut" }, 0]);
  });

  test("disconnecting while connecting logs out once the login is done", async () => {
    const { promise: login, resolve: answerLogin } = Promise.withResolvers<HttpPostResult>();
    const post = vi.fn<HttpTransport["post"]>().mockReturnValueOnce(login).mockResolvedValue(resultAnswer(true));
    const { connection } = aConnection(post);
    const connecting = connection.connect(aProfile(), "secret");

    const disconnecting = connection.disconnect();
    answerLogin(resultAnswer("abc"));
    await connecting;

    expect([await disconnecting, connection.state, post.mock.calls[1]?.[1]]).toStrictEqual([
      { kind: "loggedOut" },
      { kind: "disconnected" },
      expect.stringContaining('"method":"Session.logout"'),
    ]);
  });

  test("a lost session changes the state to disconnected and reports the loss", async () => {
    vi.useFakeTimers();
    const post = vi.fn<HttpTransport["post"]>().mockResolvedValueOnce(resultAnswer("abc"));
    const { connection, dependencies } = aConnection(post, { scheduler: systemScheduler });
    await connection.connect(aProfile(), "secret");
    post.mockResolvedValue({ kind: "unreachable", message: "timed out" });

    await vi.advanceTimersByTimeAsync(RENEW_INTERVAL_MS);

    expect([connection.state, vi.mocked(dependencies.onSessionLost).mock.calls]).toStrictEqual([
      { kind: "disconnected" },
      [[aProfile(), { kind: "unreachable", message: "timed out" }]],
    ]);
  });
});
