// Asks the Python extensions for the environment that is selected for a folder.

import {
  EXTENSION_ID as ENVIRONMENTS_ID,
  type PythonEnvironmentApi,
} from "@vscode/python-environments";
import { PVSC_EXTENSION_ID as PYTHON_ID, type PythonExtension } from "@vscode/python-extension";
import * as vscode from "vscode";

export interface Python {
  /** The directory of the environment that is selected for a folder. */
  environment(folder: vscode.Uri): Promise<string | undefined>;
  /** Call back when another environment is selected, for any folder. */
  onDidChange(callback: () => void): vscode.Disposable;
}

/** The extension that manages the Python environments, or undefined if there is none. */
export async function findPython(log: vscode.LogOutputChannel): Promise<Python | undefined> {
  // The Python Environments extension has no API while the settings leave the environments to the
  // Python extension.
  const environments = await activate<PythonEnvironmentApi>(ENVIRONMENTS_ID, log);
  if (environments) {
    return {
      environment: async (folder) => (await environments.getEnvironment(folder))?.sysPrefix,
      onDidChange: (callback) => environments.onDidChangeEnvironment(callback),
    };
  }
  const python = await activate<PythonExtension>(PYTHON_ID, log);
  if (python) {
    const api = python.environments;
    return {
      environment: async (folder) =>
        (await api.resolveEnvironment(api.getActiveEnvironmentPath(folder)))?.executable.sysPrefix,
      onDidChange: (callback) => api.onDidChangeActiveEnvironmentPath(callback),
    };
  }
  return undefined;
}

async function activate<Api>(id: string, log: vscode.LogOutputChannel): Promise<Api | undefined> {
  try {
    return await vscode.extensions.getExtension<Api | undefined>(id)?.activate();
  } catch (error) {
    log.warn(`Cannot use the extension ${id}: ${error}`);
    return undefined;
  }
}
