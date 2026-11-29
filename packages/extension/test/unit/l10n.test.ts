import { readdirSync, readFileSync } from "node:fs";
import { extname, join } from "node:path";
import { getL10nJson } from "@vscode/l10n-dev";
import { assert, describe, expect, test } from "vitest";

// The translations aren't a module of the source, so this test mirrors none: it checks the files VS Code reads.
const PACKAGE_FOLDER = join(import.meta.dirname, "../..");

function readText(path: string): string {
  return readFileSync(join(PACKAGE_FOLDER, path), "utf8");
}

/** Reads a file of messages, which maps each key to its text. */
function readMessages(path: string): Readonly<Record<string, string>> {
  const messages: unknown = JSON.parse(readText(path));
  assert(isMessages(messages), `${path} doesn't map keys to texts`);
  return messages;
}

function isMessages(value: unknown): value is Readonly<Record<string, string>> {
  return (
    typeof value === "object" &&
    value !== null &&
    !Array.isArray(value) &&
    Object.values(value).every((text) => typeof text === "string")
  );
}

/** Returns the keys of the messages the source translates with `l10n.t`, which are their English texts. */
async function sourceMessageKeys(): Promise<readonly string[]> {
  const sourceFiles = readdirSync(join(PACKAGE_FOLDER, "src"), { recursive: true, encoding: "utf8" })
    .filter((file) => extname(file) === ".ts")
    .map((file) => ({ contents: readText(join("src", file)), extension: ".ts" }));
  return Object.keys(await getL10nJson(sourceFiles));
}

/** Returns the parts of a text a translation keeps as they are: its placeholders and its command links. */
function fixedParts(text: string): readonly string[] {
  return (text.match(/\{\d+\}|\(command:[^)]+\)/g) ?? []).toSorted();
}

/** Returns each key's fixed parts in the texts, for comparing those of a translation with those of the original. */
function fixedPartsByKey(texts: Readonly<Record<string, string>>): Readonly<Record<string, readonly string[]>> {
  return Object.fromEntries(Object.entries(texts).map(([key, text]) => [key, fixedParts(text)]));
}

describe("bundle.l10n.de.json", () => {
  test("translates exactly the messages of the source", async () => {
    const german = readMessages("l10n/bundle.l10n.de.json");

    expect(Object.keys(german).toSorted()).toStrictEqual((await sourceMessageKeys()).toSorted());
  });

  test("keeps the placeholders of each message", () => {
    const german = readMessages("l10n/bundle.l10n.de.json");
    const english = Object.fromEntries(Object.keys(german).map((key) => [key, key]));

    expect(fixedPartsByKey(german)).toStrictEqual(fixedPartsByKey(english));
  });
});

describe("package.nls.de.json", () => {
  test("translates exactly the keys of package.nls.json", () => {
    expect(Object.keys(readMessages("package.nls.de.json")).toSorted()).toStrictEqual(
      Object.keys(readMessages("package.nls.json")).toSorted(),
    );
  });

  test("keeps the placeholders and command links of each text", () => {
    expect(fixedPartsByKey(readMessages("package.nls.de.json"))).toStrictEqual(
      fixedPartsByKey(readMessages("package.nls.json")),
    );
  });
});

describe("package.nls.json", () => {
  test("has exactly the keys the manifest refers to", () => {
    const manifestKeys = [...readText("package.json").matchAll(/"%([^"%]+)%"/g)].map(([, key]) => key);

    expect(Object.keys(readMessages("package.nls.json")).toSorted()).toStrictEqual(manifestKeys.toSorted());
  });
});
