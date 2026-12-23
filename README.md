# unref for Visual Studio Code

Shows the unused Python code that [unref](https://github.com/Apakottur/unref) finds in your project, faded in the editor
and listed in the Problems panel. The whole project is checked each time a file is saved.

The extension is in development and is not published yet.

## Settings

What unref reports is [configured](https://unref.readthedocs.io/en/latest/configuration/) in `pyproject.toml`. The
settings of the extension choose which unref runs, the first of:

1. `unref.path`, the path of an unref executable.
2. The unref of the project's Python environment. This is `unref.interpreter`, or else the environment selected in the
   Python extension, or else `.venv`.
3. The unref on the `PATH`.
4. The unref that comes with the extension. It also replaces one older than 0.9.0, which has no language server.

Set `unref.importStrategy` to `useBundled` to skip 2 and 3. In a workspace that is not trusted, only 4 runs.

## Development

Install [Bun](https://bun.sh/), [uv](https://docs.astral.sh/uv/), Node.js and Rust, then:

```shell
bun install
uv sync
uv run prek run -a
```

To try the extension, open this directory in VS Code and press F5.
