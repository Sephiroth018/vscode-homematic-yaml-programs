import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { CcuSession, RENEW_INTERVAL_MS } from "../../../src/ccu/ccuSession";
import { HttpJsonRpcClient } from "../../../src/ccu/httpJsonRpcClient";
import { sessionParams } from "../../../src/ccu/jsonRpcWire";
import { SystemScheduler } from "../../../src/systemScheduler";
import { errorAnswer, resultAnswer } from "../../support/jsonRpcAnswers";
import type { LoginResult, SessionOptions } from "../../../src/ccu/ccuSession";
import type { HttpTransport } from "../../../src/ccu/httpJsonRpcClient";

const CREDENTIALS = { username: "Admin", password: "secret" };

function sessionOptions(): SessionOptions {
  return { scheduler: new SystemScheduler(), onLost: vi.fn() };
}

async function logIn(post: HttpTransport["post"], options: SessionOptions): Promise<CcuSession> {
  const result = await CcuSession.logIn(new HttpJsonRpcClient({ post }), CREDENTIALS, options);
  return sessionOf(result);
}

function sessionOf(result: LoginResult): CcuSession {
  if (result.kind !== "loggedIn") {
    throw new Error(`login failed: ${result.kind}`);
  }
  return result.session;
}

function bodyOfCall(post: ReturnType<typeof vi.fn<HttpTransport["post"]>>, index: number): unknown {
  return JSON.parse(post.mock.calls[index]?.[1] ?? "null");
}

describe("CcuSession", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  test("logging in calls Session.login with the credentials", async () => {
    const post = vi.fn<HttpTransport["post"]>().mockResolvedValue(resultAnswer("abc"));

    await CcuSession.logIn(new HttpJsonRpcClient({ post }), CREDENTIALS, sessionOptions());

    expect(bodyOfCall(post, 0)).toStrictEqual({
      version: "1.1",
      method: "Session.login",
      params: { username: "Admin", password: "secret" },
    });
  });

  test("a login that returns a session ID returns logged in", async () => {
    const post = vi.fn<HttpTransport["post"]>().mockResolvedValue(resultAnswer("abc"));

    const result = await CcuSession.logIn(new HttpJsonRpcClient({ post }), CREDENTIALS, sessionOptions());

    expect(result.kind).toBe("loggedIn");
  });

  test.each([
    [
      "a result that is no session ID",
      resultAnswer(true),
      { kind: "invalidResponse", message: "the login returned no session ID" },
    ],
    ["error 501", errorAnswer(501, "invalid credentials"), { kind: "refused", message: "invalid credentials" }],
    [
      "another error",
      errorAnswer(503, "service not available"),
      { kind: "rpcError", code: 503, message: "service not available" },
    ],
    ["no response", { kind: "unreachable", message: "refused" }, { kind: "unreachable", message: "refused" }],
  ] as const)("a login answered with %s returns why it failed", async (_scenario, answer, expected) => {
    const post = vi.fn<HttpTransport["post"]>().mockResolvedValue(answer);

    const result = await CcuSession.logIn(new HttpJsonRpcClient({ post }), CREDENTIALS, sessionOptions());

    expect(result).toStrictEqual(expected);
  });

  test("an open session is renewed every five minutes", async () => {
    const post = vi.fn<HttpTransport["post"]>().mockResolvedValue(resultAnswer("abc"));
    await logIn(post, sessionOptions());

    await vi.advanceTimersByTimeAsync(2 * RENEW_INTERVAL_MS);

    expect(bodyOfCall(post, 2)).toStrictEqual({
      version: "1.1",
      method: "Session.renew",
      params: sessionParams("abc"),
    });
  });

  test("a renewal the CCU refuses reports the session as lost", async () => {
    const post = vi.fn<HttpTransport["post"]>().mockResolvedValueOnce(resultAnswer("abc"));
    const options = sessionOptions();
    await logIn(post, options);
    post.mockResolvedValue(errorAnswer(400, "access denied"));

    await vi.advanceTimersByTimeAsync(RENEW_INTERVAL_MS);

    expect(options.onLost).toHaveBeenCalledWith({ kind: "rpcError", code: 400, message: "access denied" });
  });

  test.each([
    ["no response", { kind: "unreachable", message: "timed out" }],
    ["an invalid response", { kind: "response", status: 503, body: "" }],
  ] as const)("a renewal that fails once with %s reports nothing", async (_scenario, answer) => {
    const post = vi.fn<HttpTransport["post"]>().mockResolvedValueOnce(resultAnswer("abc"));
    const options = sessionOptions();
    await logIn(post, options);
    post.mockResolvedValue(answer);

    await vi.advanceTimersByTimeAsync(RENEW_INTERVAL_MS);

    expect(options.onLost).not.toHaveBeenCalled();
  });

  test("renewals that fail until the session times out report it as lost", async () => {
    const post = vi.fn<HttpTransport["post"]>().mockResolvedValueOnce(resultAnswer("abc"));
    const options = sessionOptions();
    await logIn(post, options);
    post.mockResolvedValue({ kind: "unreachable", message: "timed out" });

    await vi.advanceTimersByTimeAsync(2 * RENEW_INTERVAL_MS);

    expect(options.onLost).toHaveBeenCalledWith({ kind: "unreachable", message: "timed out" });
  });

  test("a renewal that succeeds after a failed one keeps the session", async () => {
    const post = vi.fn<HttpTransport["post"]>().mockResolvedValueOnce(resultAnswer("abc"));
    const options = sessionOptions();
    await logIn(post, options);
    const unreachable = { kind: "unreachable", message: "timed out" } as const;
    post.mockResolvedValueOnce(unreachable).mockResolvedValueOnce(resultAnswer(true)).mockResolvedValue(unreachable);

    await vi.advanceTimersByTimeAsync(3 * RENEW_INTERVAL_MS);

    expect(options.onLost).not.toHaveBeenCalled();
  });

  test("a lost session is no longer renewed", async () => {
    const post = vi.fn<HttpTransport["post"]>().mockResolvedValueOnce(resultAnswer("abc"));
    await logIn(post, sessionOptions());
    post.mockResolvedValue(errorAnswer(400, "access denied"));

    await vi.advanceTimersByTimeAsync(3 * RENEW_INTERVAL_MS);

    expect(post).toHaveBeenCalledTimes(2);
  });

  test("running a script calls ReGa.runScript with the session and returns its output", async () => {
    const post = vi.fn<HttpTransport["post"]>().mockResolvedValueOnce(resultAnswer("abc"));
    const session = await logIn(post, sessionOptions());
    post.mockResolvedValue(resultAnswer("done\r\n"));

    const result = await session.runScript('WriteLine("done");');

    expect([result, bodyOfCall(post, 1)]).toStrictEqual([
      { kind: "scriptRun", output: "done\r\n" },
      { version: "1.1", method: "ReGa.runScript", params: { ...sessionParams("abc"), script: 'WriteLine("done");' } },
    ]);
  });

  test.each([
    [
      "a result that is no text",
      resultAnswer(true),
      { kind: "invalidResponse", message: "the script returned no output" },
    ],
    ["an error", errorAnswer(400, "access denied"), { kind: "rpcError", code: 400, message: "access denied" }],
    ["no response", { kind: "unreachable", message: "refused" }, { kind: "unreachable", message: "refused" }],
  ] as const)("a script answered with %s returns why it failed", async (_scenario, answer, expected) => {
    const post = vi.fn<HttpTransport["post"]>().mockResolvedValueOnce(resultAnswer("abc"));
    const session = await logIn(post, sessionOptions());
    post.mockResolvedValue(answer);

    const result = await session.runScript("");

    expect(result).toStrictEqual(expected);
  });

  test("logging out calls Session.logout and returns logged out", async () => {
    const post = vi.fn<HttpTransport["post"]>().mockResolvedValueOnce(resultAnswer("abc"));
    const session = await logIn(post, sessionOptions());
    post.mockResolvedValue(resultAnswer(true));

    const result = await session.logOut();

    expect([result, bodyOfCall(post, 1)]).toStrictEqual([
      { kind: "loggedOut" },
      { version: "1.1", method: "Session.logout", params: sessionParams("abc") },
    ]);
  });

  test("a failed logout returns why", async () => {
    const post = vi.fn<HttpTransport["post"]>().mockResolvedValueOnce(resultAnswer("abc"));
    const session = await logIn(post, sessionOptions());
    post.mockResolvedValue({ kind: "unreachable", message: "refused" });

    expect(await session.logOut()).toStrictEqual({ kind: "unreachable", message: "refused" });
  });

  test("a logged-out session is no longer renewed", async () => {
    const post = vi.fn<HttpTransport["post"]>().mockResolvedValue(resultAnswer("abc"));
    const session = await logIn(post, sessionOptions());
    await session.logOut();

    await vi.advanceTimersByTimeAsync(3 * RENEW_INTERVAL_MS);

    expect(post).toHaveBeenCalledTimes(2);
  });

  test("logging out a lost session calls nothing", async () => {
    const post = vi.fn<HttpTransport["post"]>().mockResolvedValueOnce(resultAnswer("abc"));
    const session = await logIn(post, sessionOptions());
    post.mockResolvedValue(errorAnswer(400, "access denied"));
    await vi.advanceTimersByTimeAsync(RENEW_INTERVAL_MS);

    const result = await session.logOut();

    expect([result, post.mock.calls.length]).toStrictEqual([{ kind: "loggedOut" }, 2]);
  });

  test("a renewal that fails after a logout reports nothing", async () => {
    const post = vi.fn<HttpTransport["post"]>().mockResolvedValueOnce(resultAnswer("abc"));
    const options = sessionOptions();
    const session = await logIn(post, options);
    const { promise: renewal, resolve: answerRenewal } = Promise.withResolvers<ReturnType<typeof errorAnswer>>();
    post.mockReturnValueOnce(renewal).mockResolvedValue(resultAnswer(true));
    await vi.advanceTimersByTimeAsync(RENEW_INTERVAL_MS);

    await session.logOut();
    answerRenewal(errorAnswer(400, "access denied"));
    await vi.runAllTimersAsync();

    expect(options.onLost).not.toHaveBeenCalled();
  });
});
