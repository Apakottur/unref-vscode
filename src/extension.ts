// Runs unref's language server in each workspace folder that has Python files.

import * as vscode from "vscode";
import { findPython } from "./python";
import { FolderServer } from "./server";

const servers = new Map<string, FolderServer>();

export async function activate(context: vscode.ExtensionContext): Promise<void> {
  const log = vscode.window.createOutputChannel("unref", { log: true });
  const python = await findPython(log);

  const open = async (folder: vscode.WorkspaceFolder) => {
    const key = folder.uri.toString();
    // unref reads the files from the disk. A folder with no Python has nothing to check, and gets no
    // cache directory.
    if (servers.has(key) || folder.uri.scheme !== "file" || !(await hasPython(folder))) {
      return;
    }
    if (servers.has(key) || !vscode.workspace.workspaceFolders?.includes(folder)) {
      return;
    }
    const server = new FolderServer(folder, context.extensionPath, python, log);
    servers.set(key, server);
    await server.update();
  };
  const update = (force = false) =>
    Promise.all([...servers.values()].map((server) => server.update(force)));

  context.subscriptions.push(
    log,
    vscode.commands.registerCommand("unref.restart", () => update(true)),
    vscode.commands.registerCommand("unref.showLogs", () => log.show()),
    vscode.workspace.onDidChangeConfiguration((event) => {
      if (event.affectsConfiguration("unref")) {
        void update();
      }
    }),
    vscode.workspace.onDidGrantWorkspaceTrust(() => void update()),
    vscode.workspace.onDidChangeWorkspaceFolders(({ added, removed }) => {
      for (const { uri } of removed) {
        void servers.get(uri.toString())?.stop();
        servers.delete(uri.toString());
      }
      added.forEach((folder) => void open(folder));
    }),
    // The first Python file of a folder.
    vscode.workspace.onDidSaveTextDocument((document) => {
      const folder = vscode.workspace.getWorkspaceFolder(document.uri);
      if (document.languageId === "python" && folder) {
        void open(folder);
      }
    }),
  );
  if (python) {
    context.subscriptions.push(python.onDidChange(() => void update()));
  }
  await Promise.all((vscode.workspace.workspaceFolders ?? []).map(open));
}

export async function deactivate(): Promise<void> {
  await Promise.all([...servers.values()].map((server) => server.stop()));
  servers.clear();
}

async function hasPython(folder: vscode.WorkspaceFolder): Promise<boolean> {
  const pattern = new vscode.RelativePattern(folder, "**/*.py");
  return (await vscode.workspace.findFiles(pattern, undefined, 1)).length > 0;
}
