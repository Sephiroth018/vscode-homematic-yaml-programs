import { describe, expect, test } from "vitest";
import { isJsonRpcResponse, jsonRpcRequestBody, sessionParams } from "../../../src/ccu/jsonRpcWire";

describe("jsonRpcRequestBody", () => {
  test("a method with parameters returns a version 1.1 request", () => {
    const body = jsonRpcRequestBody("Session.login", { username: "Admin" });

    expect(JSON.parse(body)).toStrictEqual({ version: "1.1", method: "Session.login", params: { username: "Admin" } });
  });
});

describe("sessionParams", () => {
  test("a session ID returns it as the session parameter", () => {
    expect(sessionParams("abc")).toStrictEqual({ _session_id_: "abc" });
  });
});

describe("isJsonRpcResponse", () => {
  test.each([
    ["a result", { result: "abc", error: null }],
    ["a null result", { result: null, error: null }],
    ["an error", { result: null, error: { name: "JSONRPCError", code: 501, message: "denied" } }],
  ])("a response with %s returns true", (_scenario, value) => {
    expect(isJsonRpcResponse(value)).toBe(true);
  });

  test.each([
    ["null", null],
    ["a string", "abc"],
    ["an object without a result", { error: null }],
    ["an object without an error", { result: true }],
    ["an error without a code", { result: null, error: { name: "JSONRPCError", message: "denied" } }],
    ["an error that is a string", { result: null, error: "denied" }],
  ])("%s returns false", (_scenario, value) => {
    expect(isJsonRpcResponse(value)).toBe(false);
  });
});
