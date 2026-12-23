// The tests that VS Code runs, in order, on the workspace that run.mjs opens.

import * as assert from "node:assert/strict";
import { chmodSync, existsSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import * as path from "node:path";
import * as vscode from "vscode";

const TIMEOUT = 30_000;

const tests: Record<string, () => Promise<void>> = {
  "each folder is a project of its own": async () => {
    // `used` is used in one project and not in the other.
    await waitForMessages("app/helpers.py", ["Function 'unused' is unused"]);
    await waitForMessages("library/library.py", ["Function 'used' is unused"]);
  },

  "a finding": async () => {
    const [finding, ...others] = vscode.languages.getDiagnostics(file("app/helpers.py"));
    assert.equal(others.length, 0);
    assert.equal(finding.source, "unref");
    assert.equal(finding.severity, vscode.DiagnosticSeverity.Error);
    assert.deepEqual(finding.tags, [vscode.DiagnosticTag.Unnecessary]);
    assert.deepEqual(finding.range, new vscode.Range(4, 4, 4, 10));
    assert.equal((finding.code as { value: string }).value, "unused-function");
  },

  "a save changes the findings of another file": async () => {
    const document = await vscode.workspace.openTextDocument(file("app/main.py"));
    const edit = new vscode.WorkspaceEdit();
    edit.insert(document.uri, document.lineAt(0).range.end, ", unused");
    edit.insert(document.uri, document.lineAt(document.lineCount - 1).range.end, "unused()\n");
    assert.ok(await vscode.workspace.applyEdit(edit));
    assert.ok(await document.save());
    await waitForMessages("app/helpers.py", []);
  },

  "a change from outside VS Code": async () => {
    writeFileSync(file("app/new.py").fsPath, "def other():\n    pass\n");
    await waitForMessages("app/new.py", ["Function 'other' is unused"]);
  },

  "the unref of the environment of the project": async () => {
    if (process.platform === "win32") {
      return; // The stand-in below is a shell script.
    }
    // Runs the unref of the extension under the version that the extension needs.
    const environment = file("app/.venv").fsPath;
    const unref = path.join(environment, "bin", "unref");
    const ran = path.join(environment, "ran");
    const extension = vscode.extensions.getExtension("Apakottur.unref");
    assert.ok(extension);
    const bundled = path.join(extension.extensionPath, "bundled", "bin", "unref");
    mkdirSync(path.dirname(unref), { recursive: true });
    writeFileSync(path.join(environment, "pyvenv.cfg"), "");
    writeFileSync(
      unref,
      `#!/bin/sh
if [ "$1" = --version ]; then echo "unref 0.9.0"; exit; fi
echo "$VIRTUAL_ENV" > '${ran}'
exec '${bundled}' "$@"
`,
    );
    chmodSync(unref, 0o755);

    await vscode.commands.executeCommand("unref.restart");
    assert.ok(existsSync(ran));
    await waitForMessages("app/new.py", ["Function 'other' is unused"]);

    // The setting restarts the server with the unref of the extension.
    rmSync(ran);
    await vscode.workspace
      .getConfiguration("unref", file("app"))
      .update("importStrategy", "useBundled", vscode.ConfigurationTarget.WorkspaceFolder);
    await vscode.commands.executeCommand("unref.restart");
    assert.ok(!existsSync(ran));
    await waitForMessages("app/new.py", ["Function 'other' is unused"]);
  },

  "a folder that is removed has no findings left": async () => {
    await waitForMessages("library/library.py", ["Function 'used' is unused"]);
    const uri = file("library/library.py");
    assert.ok(vscode.workspace.updateWorkspaceFolders(1, 1));
    await waitFor(
      () => vscode.languages.getDiagnostics(uri).length === 0,
      () => "the findings are still there",
    );
  },
};

export async function run(): Promise<void> {
  let failed = 0;
  for (const [name, test] of Object.entries(tests)) {
    try {
      await test();
      console.log(`ok: ${name}`);
    } catch (error) {
      failed += 1;
      console.error(`FAILED: ${name}\n${error instanceof Error ? error.stack : error}`);
    }
  }
  if (failed) {
    throw new Error(`${failed} tests failed`);
  }
}

const root = path.dirname(vscode.workspace.workspaceFile?.fsPath ?? "");

function file(name: string): vscode.Uri {
  return vscode.Uri.file(path.join(root, name));
}

function waitForMessages(name: string, expected: string[]): Promise<void> {
  const messages = () => vscode.languages.getDiagnostics(file(name)).map(({ message }) => message);
  return waitFor(
    () => JSON.stringify(messages()) === JSON.stringify(expected),
    () => `${name} has ${JSON.stringify(messages())}, not ${JSON.stringify(expected)}`,
  );
}

async function waitFor(condition: () => boolean, problem: () => string): Promise<void> {
  const end = Date.now() + TIMEOUT;
  while (!condition()) {
    assert.ok(Date.now() < end, problem());
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
}
