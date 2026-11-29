import { describe, expect, test } from "vitest";
import { ccuOrigin, passwordKey, readProfiles, withoutProfile, withProfile } from "../../src/profiles";
import { aProfile, HOME_ENTRY } from "../support/ccuFakes";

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

  test("a name and a username are read without the spaces around them", () => {
    const { profiles } = readProfiles([{ ...HOME_ENTRY, name: " Home ", username: " Admin " }]);

    expect(profiles).toStrictEqual([aProfile()]);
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
    ["a blank name", { name: " ", url: "https://ccu.local", username: "Admin" }, "entry 1 has no name"],
    ["no username", { name: "Home", url: "https://ccu.local" }, 'entry 1 "Home" has no username'],
    ["a blank username", { name: "Home", url: "https://ccu.local", username: " " }, 'entry 1 "Home" has no username'],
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

describe("withProfile", () => {
  test("a new profile is added at the end", () => {
    expect(withProfile([HOME_ENTRY], aProfile({ name: "Garden" }))).toStrictEqual([
      HOME_ENTRY,
      { ...HOME_ENTRY, name: "Garden" },
    ]);
  });

  test("a profile replaces the entry of the name it had, in its place", () => {
    const setting = [HOME_ENTRY, { ...HOME_ENTRY, name: "Garden" }];

    expect(withProfile(setting, aProfile({ name: "Renamed", username: "Other" }), "Home")).toStrictEqual([
      { ...HOME_ENTRY, name: "Renamed", username: "Other" },
      { ...HOME_ENTRY, name: "Garden" },
    ]);
  });

  test("a profile that accepts a self-signed certificate has the option", () => {
    expect(withProfile([], aProfile({ acceptsSelfSignedCertificate: true }))).toStrictEqual([
      { ...HOME_ENTRY, acceptsSelfSignedCertificate: true },
    ]);
  });

  test("entries that aren't valid stay", () => {
    expect(withProfile(["invalid", HOME_ENTRY], aProfile({ url: "http://ccu.local" }), "Home")).toStrictEqual([
      "invalid",
      { ...HOME_ENTRY, url: "http://ccu.local" },
    ]);
  });

  test("a profile added keeps an entry that isn't valid of its name", () => {
    const invalid = { name: "Home" };

    expect(withProfile([invalid], aProfile())).toStrictEqual([invalid, HOME_ENTRY]);
  });

  test("a profile replaces the valid entry of the name, not an invalid one before it", () => {
    const invalid = { name: "Home" };

    expect(withProfile([invalid, HOME_ENTRY], aProfile({ username: "Other" }), "Home")).toStrictEqual([
      invalid,
      { ...HOME_ENTRY, username: "Other" },
    ]);
  });

  test("a profile replaces the entry whose name reads as its name with spaces around it", () => {
    expect(withProfile([{ ...HOME_ENTRY, name: " Home " }], aProfile({ username: "Other" }), "Home")).toStrictEqual([
      { ...HOME_ENTRY, username: "Other" },
    ]);
  });

  test("a profile replaces only the first entry of the name", () => {
    const repeated = { ...HOME_ENTRY, username: "Other" };

    expect(withProfile([HOME_ENTRY, repeated], aProfile({ name: "Renamed" }), "Home")).toStrictEqual([
      { ...HOME_ENTRY, name: "Renamed" },
      repeated,
    ]);
  });

  test("a setting that is no list is replaced by the profile", () => {
    expect(withProfile({}, aProfile())).toStrictEqual([HOME_ENTRY]);
  });
});

describe("withoutProfile", () => {
  test("the named entry is left out and the others stay", () => {
    const garden = { name: "Garden", url: "https://garden.local", username: "Admin" };

    expect(withoutProfile(["invalid", { ...garden, name: "Home" }, garden], "Home")).toStrictEqual(["invalid", garden]);
  });

  test("only the first entry of the name is left out", () => {
    const repeated = { ...HOME_ENTRY, username: "Other" };

    expect(withoutProfile([HOME_ENTRY, repeated], "Home")).toStrictEqual([repeated]);
  });

  test("the valid entry of the name is left out, not an invalid one before it", () => {
    const invalid = { name: "Home" };

    expect(withoutProfile([invalid, HOME_ENTRY], "Home")).toStrictEqual([invalid]);
  });

  test("without an entry of the name the setting stays", () => {
    expect(withoutProfile([HOME_ENTRY], "Garden")).toStrictEqual([HOME_ENTRY]);
  });
});

describe("ccuOrigin", () => {
  test.each([
    ["https://CCU.local/", "https://ccu.local"],
    ["http://192.168.1.10:8080", "http://192.168.1.10:8080"],
    ["https://ccu.local:443", "https://ccu.local"],
  ])("%s returns %s", (text, origin) => {
    expect(ccuOrigin(text)).toBe(origin);
  });

  test.each(["ccu.local", "ftp://ccu.local", "https://proxy/ccu", "https://ccu.local?x", "https://ccu.local#x", ""])(
    "%j returns nothing",
    (text) => {
      expect(ccuOrigin(text)).toBeUndefined();
    },
  );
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
