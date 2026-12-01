import type { Datapoint, ValueType } from "./inventory";

/**
 * A type of HM Script; `idarray` is a list of object IDs to enumerate, `var` a value whose type differs from object to
 * object.
 */
export type ScriptType = "boolean" | "integer" | "real" | "string" | "time" | "object" | "idarray" | "var";

export interface ScriptParameter {
  readonly type: ScriptType;
  readonly name: string;
}

/** A method that HM Script offers on an object of the CCU. */
export interface ScriptMethod {
  readonly name: string;
  readonly parameters: readonly ScriptParameter[];
  /** Absent for a method that sets a value. */
  readonly returnType?: ScriptType;
}

// The return types are the VarType() of what each method returns on the test CCU, named as in HM Script's language
// description (VarType / Type): 9 is an object, 10 an idarray, such as Channels() returns.

/** The methods every object of the CCU has. */
const OBJECT_METHODS = [
  { name: "ID", parameters: [], returnType: "integer" },
  { name: "Name", parameters: [], returnType: "string" },
  { name: "TypeName", parameters: [], returnType: "string" },
  { name: "Type", parameters: [], returnType: "integer" },
  { name: "IsTypeOf", parameters: [{ type: "integer", name: "type" }], returnType: "boolean" },
  { name: "Internal", parameters: [], returnType: "boolean" },
  { name: "Visible", parameters: [], returnType: "boolean" },
  { name: "Enabled", parameters: [], returnType: "boolean" },
  { name: "Used", parameters: [], returnType: "boolean" },
  { name: "Unerasable", parameters: [], returnType: "boolean" },
] as const satisfies readonly ScriptMethod[];

export const DEVICE_METHODS = [
  { name: "Channels", parameters: [], returnType: "idarray" },
  { name: "Interface", parameters: [], returnType: "integer" },
  { name: "Address", parameters: [], returnType: "string" },
  { name: "HssType", parameters: [], returnType: "string" },
  { name: "Label", parameters: [], returnType: "string" },
  { name: "ReadyConfig", parameters: [], returnType: "boolean" },
  { name: "ReadyConfigChns", parameters: [], returnType: "boolean" },
  ...OBJECT_METHODS,
] as const satisfies readonly ScriptMethod[];

export const CHANNEL_METHODS = [
  { name: "Device", parameters: [], returnType: "integer" },
  { name: "DPs", parameters: [], returnType: "idarray" },
  { name: "DPByHssDP", parameters: [{ type: "string", name: "name" }], returnType: "object" },
  { name: "Interface", parameters: [], returnType: "integer" },
  { name: "Address", parameters: [], returnType: "string" },
  { name: "HssType", parameters: [], returnType: "string" },
  { name: "Label", parameters: [], returnType: "string" },
  { name: "ChnLabel", parameters: [], returnType: "string" },
  { name: "ChnNumber", parameters: [], returnType: "integer" },
  { name: "ChnDirection", parameters: [], returnType: "string" },
  // The IDs of the channel's rooms and functions, separated by tabs.
  { name: "ChnRoom", parameters: [], returnType: "string" },
  { name: "ChnFunction", parameters: [], returnType: "string" },
  { name: "ChnGroupPartnerId", parameters: [], returnType: "integer" },
  { name: "ChnAESActive", parameters: [], returnType: "boolean" },
  { name: "ChnArchive", parameters: [], returnType: "boolean" },
  { name: "ChannelType", parameters: [], returnType: "integer" },
  { name: "LastDPActionTime", parameters: [], returnType: "time" },
  ...OBJECT_METHODS,
] as const satisfies readonly ScriptMethod[];

/** The methods every datapoint has in the same types, besides `LastValue()`. */
const DATAPOINT_METHODS = [
  { name: "Timestamp", parameters: [], returnType: "time" },
  { name: "LastTimestamp", parameters: [], returnType: "time" },
  { name: "HssType", parameters: [], returnType: "string" },
  { name: "Channel", parameters: [], returnType: "integer" },
  { name: "ValueType", parameters: [], returnType: "integer" },
  { name: "ValueSubType", parameters: [], returnType: "integer" },
  { name: "ValueUnit", parameters: [], returnType: "string" },
  // Text even for a number, such as `0.000000`.
  { name: "ValueMin", parameters: [], returnType: "string" },
  { name: "ValueMax", parameters: [], returnType: "string" },
  { name: "ValueList", parameters: [], returnType: "string" },
  { name: "ValueName", parameters: [], returnType: "string" },
  { name: "Operations", parameters: [], returnType: "integer" },
  { name: "DPArchive", parameters: [], returnType: "boolean" },
  { name: "DPInfo", parameters: [], returnType: "string" },
  { name: "LastTriggerID", parameters: [], returnType: "integer" },
  ...OBJECT_METHODS,
] as const satisfies readonly ScriptMethod[];

/**
 * Lists the methods that read or write the datapoint's value, in the type of its value: `Value()` and `State()` if it
 * can be read, `State(value)` if it can be written.
 */
export function listDatapointMethods({
  valueType,
  canRead,
  canWrite,
}: Pick<Datapoint, "valueType" | "canRead" | "canWrite">): readonly ScriptMethod[] {
  const type = toScriptType(valueType);
  return [
    ...(canRead
      ? [
          { name: "Value", parameters: [], returnType: type },
          { name: "State", parameters: [], returnType: type },
        ]
      : []),
    ...(canWrite ? [{ name: "State", parameters: [{ type, name: "value" }] }] : []),
  ];
}

/**
 * Lists the methods every datapoint has, besides those of {@link listDatapointMethods}: `LastValue()` in the type of
 * its value, and the others.
 */
export function listGeneralDatapointMethods({ valueType }: Pick<Datapoint, "valueType">): readonly ScriptMethod[] {
  return [{ name: "LastValue", parameters: [], returnType: toScriptType(valueType) }, ...DATAPOINT_METHODS];
}

/** Returns the HM Script type of a datapoint's value; one of type `other` is `var`. */
export function toScriptType(valueType: ValueType): ScriptType {
  switch (valueType) {
    case "boolean":
      return "boolean";
    case "integer":
      return "integer";
    case "float":
      return "real";
    case "string":
      return "string";
    case "other":
      return "var";
  }
}
