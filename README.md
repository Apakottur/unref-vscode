# unref for Visual Studio Code

Finds unused Python code with [unref](https://github.com/Apakottur/unref). It is faded in the editor and listed in the
Problems panel. The whole project is checked again each time a file is saved.

Install the extension and open a Python project. The extension comes with `unref==0.9.1`. If your project has its own
unref, that one runs instead.

## Configuration

What unref reports is [configured](https://unref.readthedocs.io/en/latest/configuration/) in the `pyproject.toml` of
your project. These are the settings of the extension:

| Setting | Description |
| --- | --- |
| `unref.configuration` | Path of a configuration file to use instead of `pyproject.toml`, such as `./linters/unref.toml`. |
| `unref.importStrategy` | `fromEnvironment` runs your project's unref, or else the bundled one. `useBundled` always runs the bundled one. |
| `unref.interpreter` | Path of your project's Python environment or interpreter. Found automatically by default. |
| `unref.path` | Path of the unref executable to run. |

To work on the extension, see [CONTRIBUTING.md](CONTRIBUTING.md).
