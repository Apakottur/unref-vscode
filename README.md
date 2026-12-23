# unref for Visual Studio Code

Shows the unused Python code that [unref](https://github.com/Apakottur/unref), an extremely fast Python dead code
finder, finds in your project. Unused functions, classes, methods, variables and attributes are faded in the editor and
listed in the Problems panel, with a link to the documentation of each rule.

unref checks the whole project when it opens, when a file is saved, and when files change outside the editor. Unsaved
edits do not count. Each workspace folder is a project of its own.

The extension is in development and is not published yet.

## Which unref runs

The extension comes with a copy of unref, so there is nothing else to install. If your project has its own unref, that
one runs, so that the editor finds what your CI finds. The first of these is used:

1. The executable of the `unref.path` setting.
2. The unref of the project's Python environment: the one of the `unref.interpreter` setting, or else the one selected
   in the Python extension, or else the `.venv` of the workspace folder.
3. The unref on the `PATH`.
4. The unref that comes with the extension.

The one of the extension also runs, with a warning, in place of an unref older than 0.9.0, which has no language server.
In a workspace that is not trusted, only the one of the extension runs. **unref: Show Logs** shows which one is running.

unref also reads the packages of the project's Python environment, to know the classes that yours inherit from.

## Settings

| Setting                | Default           | Description                                                                                                            |
| ---------------------- | ----------------- | ---------------------------------------------------------------------------------------------------------------------- |
| `unref.importStrategy` | `fromEnvironment` | `useBundled` always runs the unref that comes with the extension, unless `unref.path` is set.                          |
| `unref.path`           |                   | The path of the unref executable to run. A relative path starts at the workspace folder.                               |
| `unref.interpreter`    |                   | The project's Python environment, by its directory or its interpreter. A relative path starts at the workspace folder. |

What unref reports is configured in the `pyproject.toml` of the project. See the
[documentation](https://unref.readthedocs.io/en/latest/configuration/).

## Commands

- **unref: Restart Server**, for example after installing another version of unref.
- **unref: Show Logs**

## Development

The extension needs [Bun](https://bun.sh/), [uv](https://docs.astral.sh/uv/) and Node.js. While the copy of unref is
built from its source, it also needs Rust.

```shell
bun install
bun run bundle       # Puts the unref of requirements.txt in `bundled`.
bun run check        # The linter, the formatter and the type checker.
bun run test         # The tests that do not need VS Code.
bun run test:vscode  # The tests in a VS Code of their own, which is downloaded.
```

To try the extension, open this directory in VS Code and press F5.
