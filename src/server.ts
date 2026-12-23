// Runs the language server of one workspace folder.

import { existsSync } from "node:fs";
import * as path from "node:path";
import * as vscode from "vscode";
import { LanguageClient } from "vscode-languageclient/node";
import {
  type Binary,
  bundledBinary,
  environmentOf,
  findBinary,
  type ImportStrategy,
  isVirtual,
  searchPath,
} from "./binary";
import type { Python } from "./python";

/** What a server runs with. The server restarts when it changes. */
interface Launch {
  binary: Binary;
  environment: string | undefined;
  /** The `unref.configuration` setting, as an absolute path. */
  configuration: string | undefined;
}

/**
 * The server of a folder. Each folder has its own, as each can have another version of unref in its
 * environment.
 */
export class FolderServer {
  private client: LanguageClient | undefined;
  private launch: Launch | undefined;
  /** The last change of the server, which the next one waits for. */
  private last: Promise<void> = Promise.resolve();

  constructor(
    private readonly folder: vscode.WorkspaceFolder,
    private readonly extension: string,
    private readonly python: Python | undefined,
    private readonly log: vscode.LogOutputChannel,
  ) {}

  /** Start the server, or restart it if what it runs with changed, or in any case if forced. */
  update(force = false): Promise<void> {
    return this.enqueue(async () => {
      const launch = await this.findLaunch();
      if (!force && JSON.stringify(launch) === JSON.stringify(this.launch)) {
        return;
      }
      await this.stopClient();
      this.launch = launch;
      await this.startClient(launch);
    });
  }

  stop(): Promise<void> {
    return this.enqueue(() => this.stopClient());
  }

  private enqueue(change: () => Promise<void>): Promise<void> {
    this.last = this.last.then(change).catch((error) => {
      this.log.error(`${this.folder.name}: ${error}`);
      this.showLogs("error", `unref cannot run in '${this.folder.name}'.`);
    });
    return this.last;
  }

  private async findLaunch(): Promise<Launch> {
    const settings = vscode.workspace.getConfiguration("unref", this.folder.uri);
    const trusted = vscode.workspace.isTrusted;
    const environment = trusted
      ? await this.findEnvironment(this.absolute(settings.get<string>("interpreter")))
      : undefined;
    const binary = await findBinary({
      trusted,
      path: this.absolute(settings.get<string>("path")),
      importStrategy: settings.get<ImportStrategy>("importStrategy", "fromEnvironment"),
      environment,
      searchPath: searchPath(process.env.PATH),
      bundled: bundledBinary(this.extension),
    });
    const configuration = this.absolute(settings.get<string>("configuration"));
    return { binary, environment, configuration };
  }

  /** The Python environment of the folder: the one of the settings, the selected one, or its `.venv`. */
  private async findEnvironment(interpreter: string | undefined): Promise<string | undefined> {
    if (interpreter !== undefined) {
      return environmentOf(interpreter);
    }
    const selected = await this.python?.environment(this.folder.uri).catch((error) => {
      this.log.warn(`${this.folder.name}: cannot get the selected environment: ${error}`);
      return undefined;
    });
    const local = path.join(this.folder.uri.fsPath, ".venv");
    // A Python of the system is selected when no other is, so it does not say much of the project.
    if (existsSync(local) && !(selected && isVirtual(selected))) {
      return local;
    }
    return selected;
  }

  private async startClient({ binary, environment, configuration }: Launch): Promise<void> {
    if (binary.warning) {
      this.log.warn(`${this.folder.name}: ${binary.warning}`);
      this.showLogs("warning", `${binary.warning} The one of the extension runs instead.`);
    }
    this.log.info(
      `${this.folder.name}: running ${binary.path}, with the Python environment ${environment ?? "that it finds"}`,
    );
    // unref checks with the active environment, unless its configuration names one.
    const active = environment && isVirtual(environment) ? { VIRTUAL_ENV: environment } : undefined;
    this.client = new LanguageClient(
      "unref",
      "unref",
      {
        command: binary.path,
        args: ["server", ...(configuration ? ["--config", configuration] : [])],
        options: { cwd: this.folder.uri.fsPath, env: { ...process.env, ...active } },
      },
      {
        documentSelector: [{ scheme: "file", language: "python" }],
        workspaceFolder: this.folder,
        outputChannel: this.log,
      },
    );
    await this.client.start();
  }

  private async stopClient(): Promise<void> {
    const client = this.client;
    this.client = undefined;
    this.launch = undefined;
    // Also clears the diagnostics. A client that did not start, or that crashed, cannot stop.
    await client?.dispose().catch((error) => this.log.warn(`${this.folder.name}: ${error}`));
  }

  /** The absolute path of a setting, or undefined if it is not set. */
  private absolute(setting: string | undefined): string | undefined {
    return setting ? path.resolve(this.folder.uri.fsPath, setting) : undefined;
  }

  private showLogs(level: "error" | "warning", message: string): void {
    const show =
      level === "error" ? vscode.window.showErrorMessage : vscode.window.showWarningMessage;
    // Not waited for, as the message stays until it is closed.
    void show(message, "Show Logs").then((choice) => choice && this.log.show());
  }
}
