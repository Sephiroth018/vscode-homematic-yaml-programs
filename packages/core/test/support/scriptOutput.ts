/** The output of an inventory script that wrote the lines and ran to its end. */
export function scriptOutput(...lines: readonly string[]): string {
  return [...lines, "done"].map((line) => `${line}\r\n`).join("");
}
