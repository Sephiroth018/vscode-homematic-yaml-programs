import { describe, expect, test } from "vitest";
import { passwordKey, readProfiles } from "../../src/profiles";
import { aProfile } from "../support/ccuFakes";

const NO_CCU_URL = "has no URL of the form http(s)://host[:port]";

describe("readProfiles", () => {
  test("a valid entry returns its profile", () => {
    const setting = [{ name: "Home", url: "https://ccu.local", username: "Admin", acceptsSelfSignedCertificate: true }];

    expect(readProfiles(setting)).toStrictEqual({
      profiles: [{ name: "Home", url: "https://ccu.local", username: "Admin", acceptsSelfSignedCertificate: true }],
      problems: [],
    });
  });

  test("an entry without acceptsSelfSignedCertificate doesn't accept one", () => {
    const { profiles } = readProfiles([{ name: "Home", url: "http://ccu.local", username: "Admin" }]);

    expect(profiles).toStrictEqual([aProfile({ url: "http://ccu.local" })]);
  });

  test("a URL is reduced to its origin", () => {
    const { profiles } = readProfiles([{ name: "Home", url: "https://CCU.local:443/", username: "Admin" }]);

    expect(profiles).toStrictEqual([aProfile({ url: "https://ccu.local" })]);
  });

  test("a setting that is no list returns a problem", () => {
    expect(readProfiles({})).toStrictEqual({ profiles: [], problems: ["the setting is not a list"] });
  });

  test.each([
    ["no object", "Home", "entry 1 is not an object"],
    ["no name", { url: "https://ccu.local", username: "Admin" }, "entry 1 has no name"],
    ["an empty name", { name: "", url: "https://ccu.local", username: "Admin" }, "entry 1 has no name"],
    ["no URL", { name: "Home", username: "Admin" }, `entry 1 "Home" ${NO_CCU_URL}`],
    ["no valid URL", { name: "Home", url: "ccu.local", username: "Admin" }, `entry 1 "Home" ${NO_CCU_URL}`],
    ["an ftp URL", { name: "Home", url: "ftp://ccu.local", username: "Admin" }, `entry 1 "Home" ${NO_CCU_URL}`],
    [
      "a URL with a path",
      { name: "Home", url: "https://proxy/ccu", username: "Admin" },
      `entry 1 "Home" ${NO_CCU_URL}`,
    ],
    [
      "a URL with a query",
      { name: "Home", url: "https://ccu.local?x", username: "Admin" },
      `entry 1 "Home" ${NO_CCU_URL}`,
    ],
    ["no username", { name: "Home", url: "https://ccu.local" }, 'entry 1 "Home" has no username'],
    [
      "a certificate option that is no boolean",
      { name: "Home", url: "https://ccu.local", username: "Admin", acceptsSelfSignedCertificate: "yes" },
      'entry 1 "Home" has an acceptsSelfSignedCertificate that is not true or false',
    ],
  ])("an entry with %s is left out with a problem", (_scenario, entry, problem) => {
    expect(readProfiles([entry])).toStrictEqual({ profiles: [], problems: [problem] });
  });

  test("a repeated name leaves out the later entry", () => {
    const entry = { name: "Home", url: "https://ccu.local", username: "Admin" };

    expect(readProfiles([entry, { ...entry, username: "Other" }])).toStrictEqual({
      profiles: [aProfile()],
      problems: ['entry 2 repeats the name "Home"'],
    });
  });
});

describe("passwordKey", () => {
  test("a renamed profile keeps its key", () => {
    expect(passwordKey(aProfile({ name: "Renamed" }))).toBe(passwordKey(aProfile()));
  });

  test.each([
    ["URL", aProfile({ url: "https://other.local" })],
    ["username", aProfile({ username: "Other" })],
  ])("another %s returns another key", (_scenario, other) => {
    expect(passwordKey(other)).not.toBe(passwordKey(aProfile()));
  });
});
