// Starts a separate VS Code with German as its display language and the extension from the source, without the
// debugger: the Extension Development Host is a window of the running VS Code, whose language is set when it starts.
import { spawnSync } from "node:child_process";
import { join } from "node:path";

const repositoryFolder = join(import.meta.dirname, "..");
// VS Code doesn't resolve a relative extension path against the folder the command runs in.
const extensionFolder = join(repositoryFolder, "packages", "extension");
const userDataFolder = join(repositoryFolder, ".vscode-test", "user-data-de");

// The shell finds the `code` command, which is a batch file on Windows, so the paths are quoted for it.
const result = spawnSync(
  `code --locale=de "--user-data-dir=${userDataFolder}" "--extensionDevelopmentPath=${extensionFolder}"`,
  { shell: true, stdio: "inherit" },
);
if (result.error !== undefined) {
  throw result.error;
}
process.exitCode = result.status ?? 1;
