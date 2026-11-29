import { describe, expect, test, vi } from "vitest";
import { askForProfile } from "../../src/profileInput";
import { aProfile } from "../support/ccuFakes";
import { givenInputs, givenPicks } from "../support/vscodeAnswers";
import { window } from "../support/vscodeMock";
import type { InputBoxOptions } from "vscode";

vi.mock("vscode", () => import("../support/vscodeMock"));

const ADDRESS_PROBLEM = "Enter an address of the form [http(s)://]host[:port].";

/** Returns the options of the input asked for in the place `index`. */
function inputOptions(index: number): InputBoxOptions {
  const options = window.showInputBox.mock.calls[index]?.[0];
  if (options === undefined) {
    throw new Error(`input ${index} wasn't asked for`);
  }
  return options;
}

describe("askForProfile", () => {
  test("an http profile is asked for without the certificate", async () => {
    givenInputs("Home", "http://CCU.local/", "Admin");

    await expect(askForProfile([])).resolves.toStrictEqual(aProfile({ url: "http://ccu.local" }));
  });

  test("the name and the username are trimmed", async () => {
    givenInputs(" Home ", "http://ccu.local", " Admin ");

    await expect(askForProfile([])).resolves.toStrictEqual(aProfile({ url: "http://ccu.local" }));
  });

  test("an https profile asks whether to accept a self-signed certificate", async () => {
    givenInputs("Home", "https://ccu.local", "Admin");
    givenPicks("Accept");

    await expect(askForProfile([])).resolves.toStrictEqual(aProfile({ acceptsSelfSignedCertificate: true }));
  });

  test("a host given https is asked for the certificate", async () => {
    givenInputs("Home", " ccu.local ", "Admin");
    givenPicks("https", "Accept");

    await expect(askForProfile([])).resolves.toStrictEqual(aProfile({ acceptsSelfSignedCertificate: true }));
  });

  test("a host given http is asked for without the certificate", async () => {
    givenInputs("Home", "ccu.local", "Admin");
    givenPicks("http");

    const profile = await askForProfile([]);

    expect([profile, window.showQuickPick.mock.calls.length]).toStrictEqual([aProfile({ url: "http://ccu.local" }), 1]);
  });

  test("a host with a port keeps its port", async () => {
    givenInputs("Home", "ccu.local:8080", "Admin");
    givenPicks("http");

    await expect(askForProfile([])).resolves.toStrictEqual(aProfile({ url: "http://ccu.local:8080" }));
  });

  test("a full URL isn't asked for the protocol", async () => {
    givenInputs("Home", "http://ccu.local", "Admin");

    await askForProfile([]);

    expect(window.showQuickPick).not.toHaveBeenCalled();
  });

  test.each([
    { step: "the name", inputs: [] },
    { step: "the URL", inputs: ["Home"] },
    { step: "the protocol", inputs: ["Home", "ccu.local"] },
    { step: "the username", inputs: ["Home", "https://ccu.local"] },
    { step: "the certificate", inputs: ["Home", "https://ccu.local", "Admin"] },
  ])("cancelling $step returns nothing", async ({ inputs }) => {
    givenInputs(...inputs);

    await expect(askForProfile([])).resolves.toBeUndefined();
  });

  test("editing starts from the profile's values", async () => {
    await askForProfile([], aProfile());

    expect(inputOptions(0)).toMatchObject({ title: "Edit Profile Home", value: "Home" });
  });

  test("editing starts the address from the host and port without the protocol", async () => {
    givenInputs("Home");

    await askForProfile([], aProfile({ url: "https://ccu.local:8443" }));

    expect(inputOptions(1).value).toBe("ccu.local:8443");
  });

  test.each([
    { url: "https://ccu.local", labels: ["https", "http"] },
    { url: "http://ccu.local", labels: ["http", "https"] },
  ])("editing a profile of $url offers its protocol first", async ({ url, labels }) => {
    givenInputs("Home", "ccu.local");

    await askForProfile([], aProfile({ url }));

    expect(window.showQuickPick.mock.calls[0]?.[0]).toMatchObject(labels.map((label) => ({ label })));
  });

  test("editing a profile that accepts a self-signed certificate offers to keep accepting it first", async () => {
    givenInputs("Home", "https://ccu.local", "Admin");

    await askForProfile([], aProfile({ acceptsSelfSignedCertificate: true }));

    expect(window.showQuickPick.mock.calls[0]?.[0]).toMatchObject([{ label: "Accept" }, { label: "Reject" }]);
  });

  test.each([
    { input: "the name", index: 0, value: "", problem: "Enter a name." },
    { input: "the name", index: 0, value: "Garden", problem: 'Profile "Garden" already exists.' },
    { input: "the name", index: 0, value: " ", problem: "Enter a name." },
    { input: "the name", index: 0, value: "Garden ", problem: 'Profile "Garden" already exists.' },
    { input: "the name", index: 0, value: "Home", problem: undefined },
    { input: "the URL", index: 1, value: "ccu.local", problem: undefined },
    { input: "the URL", index: 1, value: "ccu.local:8443", problem: undefined },
    { input: "the URL", index: 1, value: "https://ccu.local", problem: undefined },
    { input: "the URL", index: 1, value: "ccu.local/ccu", problem: ADDRESS_PROBLEM },
    { input: "the URL", index: 1, value: "ftp://ccu.local", problem: ADDRESS_PROBLEM },
    { input: "the URL", index: 1, value: "", problem: ADDRESS_PROBLEM },
    { input: "the username", index: 2, value: "", problem: "Enter a username." },
    { input: "the username", index: 2, value: " ", problem: "Enter a username." },
    { input: "the username", index: 2, value: "Admin", problem: undefined },
  ])("$input $value returns the problem $problem", async ({ index, value, problem }) => {
    givenInputs("Home", "http://ccu.local", "Admin");

    await askForProfile([aProfile(), aProfile({ name: "Garden" })], aProfile());

    expect(inputOptions(index).validateInput?.(value)).toBe(problem);
  });
});
