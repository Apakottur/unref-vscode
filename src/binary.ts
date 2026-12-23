// Finds the unref to run. Nothing here needs VS Code, so that it can be tested without it.

import { execFile } from "node:child_process";
import { existsSync, statSync } from "node:fs";
import * as path from "node:path";
import { promisify } from "node:util";

const WINDOWS = process.platform === "win32";
const NAME = WINDOWS ? "unref.exe" : "unref";

/** The first release with `unref server`. */
export const MINIMUM_VERSION = "0.9.0";

export type ImportStrategy = "fromEnvironment" | "useBundled";

export interface Search {
  /** Whether programs of the workspace may run. */
  trusted: boolean;
  /** The `unref.path` setting, as an absolute path. */
  path: string | undefined;
  importStrategy: ImportStrategy;
  /** The directory of the Python environment of the project. */
  environment: string | undefined;
  /** The directories of the `PATH`. */
  searchPath: string[];
  /** The unref that comes with the extension. */
  bundled: string;
}

export interface Binary {
  path: string;
  /** Why another unref that was found, or given, does not run. */
  warning?: string;
}

/** Find the unref to run, given how to ask an executable for its version. */
export async function findBinary(
  search: Search,
  version: (executable: string) => Promise<string> = readVersion,
): Promise<Binary> {
  const bundled = search.bundled;
  if (!search.trusted) {
    return { path: bundled };
  }
  let found = search.path;
  if (found !== undefined && !isFile(found)) {
    return { path: bundled, warning: `There is no unref at ${found}, which 'unref.path' gives.` };
  }
  if (found === undefined && search.importStrategy === "fromEnvironment") {
    found = [...(search.environment ? scripts(search.environment) : []), ...search.searchPath]
      .map((directory) => path.join(directory, NAME))
      .find(isFile);
  }
  if (found === undefined) {
    return { path: bundled };
  }
  try {
    const foundVersion = await version(found);
    if (isOlder(foundVersion, MINIMUM_VERSION)) {
      return {
        path: bundled,
        warning: `unref ${foundVersion} at ${found} is too old for the extension, which needs ${MINIMUM_VERSION} or later.`,
      };
    }
  } catch (error) {
    return { path: bundled, warning: `Cannot run the unref at ${found}: ${error}` };
  }
  return { path: found };
}

/** The unref that comes with the extension, in the directory of the extension. */
export function bundledBinary(extension: string): string {
  return path.join(extension, "bundled", "bin", NAME);
}

/** The directories of the `PATH`. A relative one could lead into the workspace, so it is left out. */
export function searchPath(variable: string | undefined): string[] {
  return (variable ?? "").split(path.delimiter).filter((directory) => path.isAbsolute(directory));
}

/** Where a Python environment has its commands. */
function scripts(environment: string): string[] {
  return [path.join(environment, WINDOWS ? "Scripts" : "bin")];
}

/** The directory of the environment that a path gives: its directory itself, or its interpreter. */
export function environmentOf(given: string): string {
  if (!isFile(given)) {
    return given;
  }
  const directory = path.dirname(given);
  return ["bin", "scripts"].includes(path.basename(directory).toLowerCase())
    ? path.dirname(directory)
    : directory;
}

/** Whether a directory is a virtual or Conda environment, rather than a Python of the system. */
export function isVirtual(environment: string): boolean {
  return ["pyvenv.cfg", "conda-meta"].some((name) => existsSync(path.join(environment, name)));
}

export async function readVersion(executable: string): Promise<string> {
  const { stdout } = await promisify(execFile)(executable, ["--version"], { timeout: 10_000 });
  const version = /^unref (\d+\.\d+\.\d+)/.exec(stdout)?.[1];
  if (version === undefined) {
    throw new Error(`unexpected version '${stdout.trim()}'`);
  }
  return version;
}

function isOlder(version: string, minimum: string): boolean {
  const [parts, minimums] = [version, minimum].map((text) => text.split(".").map(Number));
  const index = parts.findIndex((part, position) => part !== minimums[position]);
  return index !== -1 && parts[index] < minimums[index];
}

function isFile(file: string): boolean {
  return statSync(file, { throwIfNoEntry: false })?.isFile() ?? false;
}
