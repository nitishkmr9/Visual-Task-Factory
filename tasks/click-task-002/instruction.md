# Task: Implement `click.env_utils` Envvar Resolution & Secret Masking

Baseline Commit: `uncommitted-baseline`
(Target repository: `pallets/click` editable install in `/app`)

## Objective
Create `/app/src/click/env_utils.py` providing `resolve_option_env(cmd: click.Command, environ: Mapping[str, str], auto_envvar_prefix: str | None = None) -> dict[str, dict[str, Any]]` to audit how environment variables bind to Click options without exposing sensitive credentials in logs.

## Acceptance Criteria
1. Module `/app/src/click/env_utils.py` must export `resolve_option_env`.
2. For each `click.Option` in `cmd.params`:
   - Determine candidate envvar names:
     - Explicit `param.envvar` (`str` or sequence of `str`) first, in listed order.
     - If `auto_envvar_prefix` is provided and `param.allow_from_autoenv` is True, include `f"{auto_envvar_prefix}_{param.name}".upper()` (hyphens replaced by underscores).
   - Pick the first candidate present in `environ` (`source_envvar`), or `None` if unset.
   - If the option name or any candidate envvar contains `"secret"`, `"token"`, `"password"`, or `"key"` (case-insensitive), mark `"masked": True` and set `"value"` to `"***REDACTED***"` whenever set (and `None` when unset). Otherwise `"masked": False` and `"value"` is the resolved envvar string (or `None`).
3. Return a dict keyed by `param.name` with keys `('source_envvar', 'value', 'masked', 'candidates')`.
