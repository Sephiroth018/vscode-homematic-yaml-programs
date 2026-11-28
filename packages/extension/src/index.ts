import { createExtension } from "./extension";

// VS Code calls these two by name.
export const { activate, deactivate } = createExtension();
