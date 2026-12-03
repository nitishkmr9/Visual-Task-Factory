# Task: Implement `click.introspect` Command Tree Inspector

Baseline Commit: `uncommitted-baseline`
(Target repository: `pallets/click` editable install in `/app`)

## Objective
Create a new module `/app/src/click/introspect.py` exposing `introspect_command(cmd: click.Command) -> dict[str, Any]` that deterministically inspects any `click.Command` or nested `click.Group` hierarchy and returns a JSON-serializable specification dictionary.

## Acceptance Criteria
1. Module path `/app/src/click/introspect.py` must be importable as `import click.introspect` or `from click.introspect import introspect_command`.
2. Calling `introspect_command(cmd)` on any `click.Command` or `click.Group` must return a dictionary containing:
   - `"name"`: `cmd.name or ""` (`str`)
   - `"is_group"`: `isinstance(cmd, click.Group)` (`bool`)
   - `"help"`: `(cmd.help or "").strip()` (`str`)
   - `"params"`: list of parameter descriptors in declaration order, each containing:
     - `"name"`: `param.name`
     - `"kind"`: `"option"` for `click.Option`, `"argument"` for `click.Argument`
     - `"opts"`: `list(param.opts)`
     - `"secondary_opts"`: `list(getattr(param, "secondary_opts", []))`
     - `"type_name"`: `param.type.name`
     - `"required"`: `bool(param.required)`
     - `"multiple"`: `bool(param.multiple)`
     - `"hidden"`: `bool(getattr(param, "hidden", False))`
     - `"envvar"`: `param.envvar`
     - `"default"`: JSON-safe default value (`None` if `param.default is None` or callable; otherwise `param.default`)
   - `"subcommands"`: dictionary mapping subcommand name (`str`) to its recursive `introspect_command(...)` result (empty `{}` for leaf commands).
3. Calling `json.dumps(introspect_command(cmd))` must succeed without `TypeError` even when defaults are functions or `Enum` / `Path` values.
4. Do not break any existing `click` imports or behavior.
