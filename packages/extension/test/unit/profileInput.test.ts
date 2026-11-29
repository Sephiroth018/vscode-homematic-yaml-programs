import { describe, expect, test, vi } from "vitest";
import { askForProfile } from "../../src/profileInput";
import { aProfile } from "../support/ccuFakes";
import { givenInputs } from "../support/vscodeAnswers";
import { window } from "../support/vscodeMock";
import type { InputBoxOptions } from "vscode";

vi.mock("vscode", () => import("../support/vscodeMock"));

function givenCertificateChoice(label: string): void {
  window.showQuickPick.mockImplementation((choices: readonly { readonly label: string }[]) =>
    Promise.resolve(choices.find((choice) => choice.label === label)),
  );
}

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
    givenCertificateChoice("Accept it");

    await expect(askForProfile([])).resolves.toStrictEqual(aProfile({ acceptsSelfSignedCertificate: true }));
  });

  test.each([
    { step: "the name", inputs: [] },
    { step: "the URL", inputs: ["Home"] },
    { step: "the username", inputs: ["Home", "https://ccu.local"] },
    { step: "the certificate", inputs: ["Home", "https://ccu.local", "Admin"] },
  ])("cancelling $step returns nothing", async ({ inputs }) => {
    givenInputs(...inputs);

    await expect(askForProfile([])).resolves.toBeUndefined();
  });

  test("editing starts from the profile's values", async () => {
    await askForProfile([], aProfile());

    expect(inputOptions(0)).toMatchObject({ title: "Edit CCU Profile Home", value: "Home" });
  });

  test("editing a profile that accepts a self-signed certificate offers to keep accepting it first", async () => {
    givenInputs("Home", "https://ccu.local", "Admin");

    await askForProfile([], aProfile({ acceptsSelfSignedCertificate: true }));

    expect(window.showQuickPick.mock.calls[0]?.[0]).toMatchObject([{ label: "Accept it" }, { label: "Reject it" }]);
  });

  test.each([
    { input: "the name", index: 0, value: "", problem: "Enter a name." },
    { input: "the name", index: 0, value: "Garden", problem: 'There is a profile named "Garden" already.' },
    { input: "the name", index: 0, value: " ", problem: "Enter a name." },
    { input: "the name", index: 0, value: "Garden ", problem: 'There is a profile named "Garden" already.' },
    { input: "the name", index: 0, value: "Home", problem: undefined },
    { input: "the URL", index: 1, value: "ccu.local", problem: "Enter an address of the form http(s)://host[:port]." },
    { input: "the URL", index: 1, value: "https://ccu.local", problem: undefined },
    { input: "the username", index: 2, value: "", problem: "Enter a username." },
    { input: "the username", index: 2, value: " ", problem: "Enter a username." },
    { input: "the username", index: 2, value: "Admin", problem: undefined },
  ])("$input $value returns the problem $problem", async ({ index, value, problem }) => {
    givenInputs("Home", "http://ccu.local", "Admin");

    await askForProfile([aProfile(), aProfile({ name: "Garden" })], aProfile());

    expect(inputOptions(index).validateInput?.(value)).toBe(problem);
  });
});
