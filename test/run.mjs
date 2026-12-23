// Runs the tests of index.ts in a VS Code of their own, on a copy of the projects of `fixture`.

import { cpSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import * as path from "node:path";
import { runTests } from "@vscode/test-electron";

const root = path.resolve(import.meta.dirname, "..");
// The path of a socket of VS Code is under it, which is too long under some working directories.
const directory = mkdtempSync(path.join(tmpdir(), "unref-"));
const projects = path.join(directory, "projects");
cpSync(path.join(root, "test", "fixture"), projects, { recursive: true });
try {
  await runTests({
    extensionDevelopmentPath: root,
    extensionTestsPath: path.join(root, "dist", "test", "index.js"),
    launchArgs: [
      path.join(projects, "test.code-workspace"),
      `--user-data-dir=${path.join(directory, "user")}`,
      `--extensions-dir=${path.join(directory, "extensions")}`,
      "--disable-workspace-trust",
      ...process.argv.slice(2),
    ],
  });
} finally {
  rmSync(directory, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
}
