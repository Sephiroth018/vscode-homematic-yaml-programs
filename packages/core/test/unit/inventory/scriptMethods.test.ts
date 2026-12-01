import { describe, expect, test } from "vitest";
import { listDatapointMethods, listGeneralDatapointMethods } from "../../../src/inventory/scriptMethods";
import type { ValueType } from "../../../src/inventory/inventory";
import type { ScriptType } from "../../../src/inventory/scriptMethods";

describe("listDatapointMethods", () => {
  test("a datapoint that can be read returns Value() and State()", () => {
    const methods = listDatapointMethods({ valueType: "float", canRead: true, canWrite: false });

    expect(methods).toStrictEqual([
      { name: "Value", parameters: [], returnType: "real" },
      { name: "State", parameters: [], returnType: "real" },
    ]);
  });

  test("a datapoint that can be written returns State(value)", () => {
    const methods = listDatapointMethods({ valueType: "float", canRead: false, canWrite: true });

    expect(methods).toStrictEqual([{ name: "State", parameters: [{ type: "real", name: "value" }] }]);
  });

  test("a datapoint that can be read and written returns both", () => {
    const methods = listDatapointMethods({ valueType: "boolean", canRead: true, canWrite: true });

    expect(methods.map(({ name, parameters }) => `${name}(${String(parameters.length)})`)).toStrictEqual([
      "Value(0)",
      "State(0)",
      "State(1)",
    ]);
  });

  test("a datapoint that can be neither read nor written returns none", () => {
    expect(listDatapointMethods({ valueType: "string", canRead: false, canWrite: false })).toStrictEqual([]);
  });

  test.each<{ valueType: ValueType; type: ScriptType }>([
    { valueType: "boolean", type: "boolean" },
    { valueType: "integer", type: "integer" },
    { valueType: "float", type: "real" },
    { valueType: "string", type: "string" },
    { valueType: "other", type: "var" },
  ])("a value of type $valueType is $type in HM Script", ({ valueType, type }) => {
    const [value] = listDatapointMethods({ valueType, canRead: true, canWrite: false });

    expect(value?.returnType).toBe(type);
  });
});

describe("listGeneralDatapointMethods", () => {
  test("LastValue() comes first, in the type of the datapoint's value", () => {
    const [lastValue] = listGeneralDatapointMethods({ valueType: "integer" });

    expect(lastValue).toStrictEqual({ name: "LastValue", parameters: [], returnType: "integer" });
  });
});
