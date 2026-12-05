// The IDs the extension's manifest contributes, so that every module refers to them the same way.

export const CONNECT_COMMAND = "homematicYamlPrograms.connect";
export const DISCONNECT_COMMAND = "homematicYamlPrograms.disconnect";
export const REMOVE_PASSWORD_COMMAND = "homematicYamlPrograms.removePassword";
export const ADD_PROFILE_COMMAND = "homematicYamlPrograms.addProfile";
export const EDIT_PROFILE_COMMAND = "homematicYamlPrograms.editProfile";
export const REMOVE_PROFILE_COMMAND = "homematicYamlPrograms.removeProfile";
export const SHOW_PROFILES_COMMAND = "homematicYamlPrograms.showProfiles";
export const EDIT_PROFILES_JSON_COMMAND = "homematicYamlPrograms.editProfilesJson";
export const REFRESH_INVENTORY_COMMAND = "homematicYamlPrograms.refreshInventory";

export const PROFILES_VIEW = "homematicYamlPrograms.profiles";
export const DEVICES_VIEW = "homematicYamlPrograms.devices";

/**
 * The context key with the inventory's state, or `connecting` while a connect is under way, by which the manifest picks
 * the views' welcome texts.
 */
export const INVENTORY_STATE_CONTEXT = "homematicYamlPrograms.inventoryState";
