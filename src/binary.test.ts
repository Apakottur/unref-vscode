import { afterEach, beforeEach, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import * as path from "node:path";
import { environmentOf, findBinary, isVirtual, type Search, searchPath } from "./binary";

const WINDOWS = process.platform === "win32";
const SCRIPTS = WINDOWS ? "Scripts" : "bin";
const NAME = WINDOWS ? "unref.exe" : "unref";
const BUNDLED = "bundled-unref";

let directory: string;
beforeEach(() => {
  directory = mkdtempSync(path.join(tmpdir(), "unref-vscode-"));
});
afterEach(() => rmSync(directory, { recursive: true }));

function touch(...names: string[]): string {
  const file = path.join(directory, ...names);
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, "");
  return file;
}

function find(search: Partial<Search>, version: () => Promise<string> = async () => "0.9.0") {
  return findBinary(
    {
      trusted: true,
      path: undefined,
      importStrategy: "fromEnvironment",
      environment: undefined,
      searchPath: [],
      bundled: BUNDLED,
      ...search,
    },
    version,
  );
}

test("the order of the places", async () => {
  const given = touch("given", NAME);
  const local = touch("environment", SCRIPTS, NAME);
  const global = touch("global", NAME);
  const all = {
    path: given,
    environment: path.join(directory, "environment"),
    searchPath: [path.join(directory, "empty"), path.join(directory, "global")],
  };

  expect(await find(all)).toEqual({ path: given });
  expect(await find({ ...all, path: undefined })).toEqual({ path: local });
  expect(await find({ searchPath: all.searchPath })).toEqual({ path: global });
  expect(await find({})).toEqual({ path: BUNDLED });
  // The setting of the path goes before the strategy.
  expect(await find({ ...all, importStrategy: "useBundled" })).toEqual({ path: given });
  expect(await find({ ...all, path: undefined, importStrategy: "useBundled" })).toEqual({
    path: BUNDLED,
  });
});

test("nothing of an untrusted workspace runs", async () => {
  const given = touch("given", NAME);
  const search = { trusted: false, path: given, searchPath: [path.dirname(given)] };

  const binary = await find(search, () => {
    throw new Error("it ran");
  });

  expect(binary).toEqual({ path: BUNDLED });
});

test("an unref without a server is replaced", async () => {
  const given = touch(NAME);

  for (const version of ["0.8.0", "0.8.12"]) {
    const binary = await find({ path: given }, async () => version);
    expect(binary.path).toBe(BUNDLED);
    expect(binary.warning).toContain(`unref ${version} at ${given} is too old`);
  }
  for (const version of ["0.9.0", "0.10.0", "1.0.0"]) {
    expect(await find({ path: given }, async () => version)).toEqual({ path: given });
  }
});

test("an unref that does not run is replaced", async () => {
  // An empty file is not a program.
  const given = touch(NAME);
  const binary = await findBinary({
    trusted: true,
    path: given,
    importStrategy: "fromEnvironment",
    environment: undefined,
    searchPath: [],
    bundled: BUNDLED,
  });

  expect(binary.path).toBe(BUNDLED);
  expect(binary.warning).toContain(`Cannot run the unref at ${given}`);
});

test("a path that does not exist is replaced", async () => {
  const missing = path.join(directory, "missing");
  const binary = await find({ path: missing });

  expect(binary.path).toBe(BUNDLED);
  expect(binary.warning).toContain(`There is no unref at ${missing}`);
});

test("the environment of a directory or an interpreter", () => {
  const environment = path.join(directory, "environment");
  const python = touch("environment", SCRIPTS, "python");
  // Conda on Windows has the interpreter at the top.
  const top = touch("conda", "python.exe");

  expect(environmentOf(environment)).toBe(environment);
  expect(environmentOf(python)).toBe(environment);
  expect(environmentOf(top)).toBe(path.join(directory, "conda"));
});

test("virtual and Conda environments", () => {
  touch("venv", "pyvenv.cfg");
  touch("conda", "conda-meta", "history");
  touch("system", "bin", "python");

  expect(isVirtual(path.join(directory, "venv"))).toBe(true);
  expect(isVirtual(path.join(directory, "conda"))).toBe(true);
  expect(isVirtual(path.join(directory, "system"))).toBe(false);
});

test("relative directories of the PATH are left out", () => {
  const absolute = path.resolve("/tools");
  expect(searchPath([absolute, ".", "", "bin"].join(path.delimiter))).toEqual([absolute]);
  expect(searchPath(undefined)).toEqual([]);
});
