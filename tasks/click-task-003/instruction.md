# Task: Implement `click.help_audit` Help Text & Option Flag Auditor

Baseline Commit: `uncommitted-baseline`
(Target repository: `pallets/click` editable install in `/app`)

## Objective
Create `/app/src/click/help_audit.py` exposing `audit_command_help(cmd: click.Command, width: int = 80) -> dict[str, Any]` to verify rendered help text formatting and detect UX issues across a Click command hierarchy.

## Acceptance Criteria
1. Module `/app/src/click/help_audit.py` must be importable via `from click.help_audit import audit_command_help`.
2. Render the command help text using `click.Context(cmd, terminal_width=width).get_help()`.
3. Return a dictionary containing:
   - `"missing_help_options"`: sorted list of `"<cmd_path>:<option_name>"` strings for every non-hidden `click.Option` across `cmd` and nested subcommands where `(opt.help or "").strip() == ""` (skipping Click's built-in `help` option if present).
   - `"duplicate_flags"`: sorted list of flag strings (e.g., `"-v"`) that appear more than once within the same command's options (including `opts` + `secondary_opts`).
   - `"max_line_length"`: integer maximum character length across all lines of the root command's rendered help output.
   - `"exceeds_width"`: boolean indicating `max_line_length > width`.
   - `"passed"`: boolean `True` iff `missing_help_options` is empty, `duplicate_flags` is empty, and `exceeds_width` is `False`.
