#!/usr/bin/env python3
"""Automated Harbor v0.25.x task-generation pipeline for pallets/click.

Analyzes Python modules under src/click using the standard-library AST parser,
locks the repository baseline commit SHA, emits self-contained Harbor v0.25.x
task packages under tasks/<task-id>/, and validates every generated package
against Harbor's directory, TOML, Dockerfile, test, and oracle contracts.
"""

from __future__ import annotations

import argparse
import ast
import json
import os
import shutil
import stat
import subprocess
import sys
import tomllib
from dataclasses import dataclass, asdict
from pathlib import Path
from typing import Any

try:
    import yaml  # type: ignore
except ImportError:
    yaml = None


@dataclass
class ModuleSummary:
    module_name: str
    relative_path: str
    line_count: int
    classes: list[str]
    functions: list[str]
    click_decorators: list[str]
    docstring_excerpt: str


@dataclass
class TaskSpec:
    task_id: str
    title: str
    target_module: str
    difficulty: str
    tags: list[str]
    instruction_md: str
    test_outputs_py: str
    solve_sh: str


DEFAULT_CONFIG: dict[str, Any] = {
    "harbor_version": "0.25.x",
    "schema_version": "1.0",
    "repository": {
        "name": "pallets/click",
        "fork": "nitishkmr9/visualtaskfactory",
        "source_dir": "src/click",
        "baseline_ref": "HEAD",
    },
    "output": {
        "tasks_dir": "tasks",
        "stage_repo": True,
    },
    "defaults": {
        "author_name": "Innodata AI Hackathon Team",
        "author_email": "nitishkmr9999@gmail.com",
        "category": "software-engineering",
        "environment": {
            "base_image": "python:3.11-slim",
            "cpus": 1,
            "memory_mb": 2048,
            "storage_mb": 4096,
            "allow_internet": False,
        },
        "agent": {"timeout_sec": 300.0},
        "verifier": {"timeout_sec": 120.0},
    },
}


def _parse_scalar(raw: str) -> Any:
    val = raw.strip()
    if (val.startswith('"') and val.endswith('"')) or (
        val.startswith("'") and val.endswith("'")
    ):
        return val[1:-1]
    if val.lower() == "true":
        return True
    if val.lower() == "false":
        return False
    try:
        return int(val)
    except ValueError:
        pass
    try:
        return float(val)
    except ValueError:
        return val


def _parse_inline_list(val_str: str) -> list[Any]:
    inner = val_str.strip()[1:-1].strip()
    if not inner:
        return []
    return [_parse_scalar(item) for item in inner.split(",") if item.strip()]


def _fallback_parse_config(raw_text: str) -> dict[str, Any]:
    cfg = json.loads(json.dumps(DEFAULT_CONFIG))
    stack: list[tuple[int, Any]] = [(-1, cfg)]
    for raw_line in raw_text.splitlines():
        stripped = raw_line.strip()
        if not stripped or stripped.startswith("#"):
            continue
        indent = len(raw_line) - len(raw_line.lstrip(" "))

        if stripped.startswith("- "):
            while len(stack) > 1 and indent <= stack[-1][0]:
                stack.pop()
            parent = stack[-1][1]
            if not isinstance(parent, list):
                continue
            item_body = stripped[2:].strip()
            if ":" in item_body:
                k, rest = item_body.split(":", 1)
                val_str = rest.strip()
                item_dict: dict[str, Any] = {}
                if val_str.startswith("[") and val_str.endswith("]"):
                    item_dict[k.strip()] = _parse_inline_list(val_str)
                elif val_str:
                    item_dict[k.strip()] = _parse_scalar(val_str)
                parent.append(item_dict)
                stack.append((indent, item_dict))
            else:
                parent.append(_parse_scalar(item_body))
            continue

        if ":" not in stripped:
            continue
        key, rest = stripped.split(":", 1)
        key = key.strip()
        val_str = rest.strip()
        while len(stack) > 1 and indent <= stack[-1][0]:
            stack.pop()
        parent = stack[-1][1]
        if not isinstance(parent, dict):
            continue
        if not val_str:
            child = parent.get(key)
            if key == "tasks":
                child_list: list[Any] = []
                parent[key] = child_list
                stack.append((indent, child_list))
            else:
                if not isinstance(child, dict):
                    child = {}
                    parent[key] = child
                stack.append((indent, child))
        elif val_str.startswith("[") and val_str.endswith("]"):
            parent[key] = _parse_inline_list(val_str)
        else:
            parent[key] = _parse_scalar(val_str)
    return cfg


def load_config(config_path: Path) -> dict[str, Any]:
    if not config_path.exists():
        return DEFAULT_CONFIG
    raw_text = config_path.read_text(encoding="utf-8")
    if yaml is not None:
        loaded = yaml.safe_load(raw_text) or {}
        return {**DEFAULT_CONFIG, **loaded}
    return _fallback_parse_config(raw_text)


def get_baseline_commit(repo_root: Path, ref: str = "HEAD") -> str:
    if not (repo_root / ".git").exists():
        return "uncommitted-baseline"
    try:
        out = subprocess.check_output(
            ["git", "rev-parse", ref],
            cwd=str(repo_root),
            stderr=subprocess.DEVNULL,
            text=True,
        )
        return out.strip()
    except (subprocess.CalledProcessError, FileNotFoundError):
        return "uncommitted-baseline"


def analyze_click_source(source_dir: Path) -> list[ModuleSummary]:
    """Parse every Python module in src/click with ast and extract structural metadata."""
    if not source_dir.exists():
        return []

    summaries: list[ModuleSummary] = []
    for py_file in sorted(source_dir.glob("*.py")):
        content = py_file.read_text(encoding="utf-8")
        tree = ast.parse(content, filename=str(py_file))

        classes: list[str] = []
        functions: list[str] = []
        decorators: set[str] = set()

        for node in tree.body:
            if isinstance(node, ast.ClassDef):
                classes.append(node.name)
            elif isinstance(node, (ast.FunctionDef, ast.AsyncFunctionDef)):
                functions.append(node.name)
                for dec in node.decorator_list:
                    if isinstance(dec, ast.Name):
                        decorators.add(dec.id)
                    elif isinstance(dec, ast.Attribute):
                        decorators.add(dec.attr)

        doc = ast.get_docstring(tree) or ""
        first_line = doc.strip().splitlines()[0] if doc.strip() else "Click internal module"
        summaries.append(
            ModuleSummary(
                module_name=py_file.stem,
                relative_path=f"src/click/{py_file.name}",
                line_count=len(content.splitlines()),
                classes=classes,
                functions=functions,
                click_decorators=sorted(decorators),
                docstring_excerpt=first_line[:140],
            )
        )
    return summaries


def build_task_specs(
    summaries: list[ModuleSummary],
    baseline_commit: str,
    cfg: dict[str, Any] | None = None,
) -> list[TaskSpec]:
    summary_by_mod = {s.module_name: s for s in summaries}

    core_info = summary_by_mod.get("core")
    core_context = (
        f"(Baseline `src/click/core.py`: {core_info.line_count} lines, "
        f"{len(core_info.classes)} classes including Command/Group/Option/Argument)"
        if core_info
        else "(Target repository: `pallets/click` editable install in `/app`)"
    )

    fmt_info = summary_by_mod.get("formatting")
    fmt_context = (
        f"(Baseline `src/click/formatting.py`: {fmt_info.line_count} lines, "
        f"{len(fmt_info.classes)} classes including HelpFormatter)"
        if fmt_info
        else "(Target repository: `pallets/click` editable install in `/app`)"
    )

    task_001 = TaskSpec(
        task_id="click-task-001",
        title="Command Tree Introspection Utility",
        target_module="core.py",
        difficulty="medium",
        tags=["click", "introspection", "cli", "harbor-v0.25"],
        instruction_md=f"""# Task: Implement `click.introspect` Command Tree Inspector

Baseline Commit: `{baseline_commit}`
{core_context}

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
   - `"subcommands"`: dictionary mapping subcommand name (`str`) to its recursive `introspect_command(...)` result (empty `{{}}` for leaf commands).
3. Calling `json.dumps(introspect_command(cmd))` must succeed without `TypeError` even when defaults are functions or `Enum` / `Path` values.
4. Do not break any existing `click` imports or behavior.
""",
        test_outputs_py="""import json
import click
from click.introspect import introspect_command


def test_leaf_command_introspection():
    @click.command("build")
    @click.option("--count", "-c", type=int, default=3, show_default=True)
    @click.option("--secret", hidden=True, envvar="BUILD_SECRET")
    @click.argument("target", type=click.Path())
    def build(count, secret, target):
        \"\"\"Build a target artifact.\"\"\"

    spec = introspect_command(build)
    assert spec["name"] == "build"
    assert spec["is_group"] is False
    assert spec["help"] == "Build a target artifact."
    assert spec["subcommands"] == {}

    by_name = {p["name"]: p for p in spec["params"]}
    assert by_name["count"]["kind"] == "option"
    assert "--count" in by_name["count"]["opts"]
    assert by_name["count"]["default"] == 3
    assert by_name["secret"]["hidden"] is True
    assert by_name["secret"]["envvar"] == "BUILD_SECRET"
    assert by_name["target"]["kind"] == "argument"
    assert by_name["target"]["required"] is True
    json.dumps(spec)


def test_nested_group_and_callable_default():
    def dynamic_default():
        return "auto"

    @click.group("cli")
    @click.option("--verbose", is_flag=True, default=False)
    def cli(verbose):
        \"\"\"Root CLI.\"\"\"

    @cli.group("db")
    def db():
        \"\"\"Database tools.\"\"\"

    @db.command("migrate")
    @click.option("--tag", default=dynamic_default)
    def migrate(tag):
        \"\"\"Run migrations.\"\"\"

    spec = introspect_command(cli)
    assert spec["is_group"] is True
    assert "db" in spec["subcommands"]
    db_spec = spec["subcommands"]["db"]
    assert db_spec["is_group"] is True
    assert "migrate" in db_spec["subcommands"]
    mig_spec = db_spec["subcommands"]["migrate"]
    assert mig_spec["params"][0]["default"] is None
    json.dumps(spec)
""",
        solve_sh="""#!/usr/bin/env bash
set -euo pipefail

cat <<'EOF' > /app/src/click/introspect.py
from __future__ import annotations

from enum import Enum
from pathlib import PurePath
import typing as t

import click


def _serialize_default(value: t.Any) -> t.Any:
    if value is None or callable(value):
        return None
    if isinstance(value, (str, int, float, bool)):
        return value
    if isinstance(value, Enum):
        return value.value
    if isinstance(value, PurePath):
        return str(value)
    if isinstance(value, (list, tuple)):
        return [_serialize_default(item) for item in value]
    if isinstance(value, dict):
        return {str(k): _serialize_default(v) for k, v in value.items()}
    return str(value)


def _describe_param(param: click.Parameter) -> dict[str, t.Any]:
    kind = "option" if isinstance(param, click.Option) else "argument"
    return {
        "name": param.name or "",
        "kind": kind,
        "opts": list(param.opts),
        "secondary_opts": list(getattr(param, "secondary_opts", [])),
        "type_name": getattr(param.type, "name", type(param.type).__name__),
        "required": bool(param.required),
        "multiple": bool(param.multiple),
        "hidden": bool(getattr(param, "hidden", False)),
        "envvar": param.envvar,
        "default": _serialize_default(param.default),
    }


def introspect_command(cmd: click.Command) -> dict[str, t.Any]:
    subcommands: dict[str, t.Any] = {}
    if isinstance(cmd, click.Group):
        for sub_name in sorted(cmd.commands):
            sub_cmd = cmd.commands[sub_name]
            subcommands[sub_name] = introspect_command(sub_cmd)

    return {
        "name": cmd.name or "",
        "is_group": isinstance(cmd, click.Group),
        "help": (cmd.help or "").strip(),
        "params": [_describe_param(p) for p in cmd.params],
        "subcommands": subcommands,
    }
EOF
""",
    )

    task_002 = TaskSpec(
        task_id="click-task-002",
        title="Hierarchical Envvar Precedence & Secret Masking",
        target_module="core.py",
        difficulty="medium",
        tags=["click", "envvar", "security", "harbor-v0.25"],
        instruction_md=f"""# Task: Implement `click.env_utils` Envvar Resolution & Secret Masking

Baseline Commit: `{baseline_commit}`
{core_context}

## Objective
Create `/app/src/click/env_utils.py` providing `resolve_option_env(cmd: click.Command, environ: Mapping[str, str], auto_envvar_prefix: str | None = None) -> dict[str, dict[str, Any]]` to audit how environment variables bind to Click options without exposing sensitive credentials in logs.

## Acceptance Criteria
1. Module `/app/src/click/env_utils.py` must export `resolve_option_env`.
2. For each `click.Option` in `cmd.params`:
   - Determine candidate envvar names:
     - Explicit `param.envvar` (`str` or sequence of `str`) first, in listed order.
     - If `auto_envvar_prefix` is provided and `param.allow_from_autoenv` is True, include `f"{{auto_envvar_prefix}}_{{param.name}}".upper()` (hyphens replaced by underscores).
   - Pick the first candidate present in `environ` (`source_envvar`), or `None` if unset.
   - If the option name or any candidate envvar contains `"secret"`, `"token"`, `"password"`, or `"key"` (case-insensitive), mark `"masked": True` and set `"value"` to `"***REDACTED***"` whenever set (and `None` when unset). Otherwise `"masked": False` and `"value"` is the resolved envvar string (or `None`).
3. Return a dict keyed by `param.name` with keys `{"source_envvar", "value", "masked", "candidates"}`.
""",
        test_outputs_py="""import click
from click.env_utils import resolve_option_env


def test_envvar_precedence_and_secret_masking():
    @click.command()
    @click.option("--host", envvar=["PRIMARY_HOST", "FALLBACK_HOST"])
    @click.option("--port", default=8080)
    @click.option("--api-token", envvar="APP_API_TOKEN")
    def serve(host, port, api_token):
        pass

    resolved = resolve_option_env(
        serve,
        environ={
            "FALLBACK_HOST": "127.0.0.1",
            "PRIMARY_HOST": "0.0.0.0",
            "MYAPP_PORT": "9000",
            "APP_API_TOKEN": "tok_live_12345",
        },
        auto_envvar_prefix="MYAPP",
    )

    assert resolved["host"]["source_envvar"] == "PRIMARY_HOST"
    assert resolved["host"]["value"] == "0.0.0.0"
    assert resolved["host"]["masked"] is False

    assert resolved["port"]["source_envvar"] == "MYAPP_PORT"
    assert resolved["port"]["value"] == "9000"
    assert resolved["port"]["masked"] is False

    assert resolved["api_token"]["source_envvar"] == "APP_API_TOKEN"
    assert resolved["api_token"]["masked"] is True
    assert resolved["api_token"]["value"] == "***REDACTED***"


def test_unset_secret_remains_none():
    @click.command()
    @click.option("--db-password", envvar="DB_PASSWORD")
    def connect(db_password):
        pass

    resolved = resolve_option_env(connect, environ={})
    assert resolved["db_password"]["source_envvar"] is None
    assert resolved["db_password"]["masked"] is True
    assert resolved["db_password"]["value"] is None
""",
        solve_sh="""#!/usr/bin/env bash
set -euo pipefail

cat <<'EOF' > /app/src/click/env_utils.py
from __future__ import annotations

import typing as t
from collections.abc import Mapping

import click

_SENSITIVE_MARKERS = ("secret", "token", "password", "key")


def _is_sensitive(name: str, candidates: list[str]) -> bool:
    haystack = " ".join([name, *candidates]).lower()
    return any(marker in haystack for marker in _SENSITIVE_MARKERS)


def resolve_option_env(
    cmd: click.Command,
    environ: Mapping[str, str],
    auto_envvar_prefix: str | None = None,
) -> dict[str, dict[str, t.Any]]:
    results: dict[str, dict[str, t.Any]] = {}

    for param in cmd.params:
        if not isinstance(param, click.Option):
            continue

        param_name = param.name or ""
        candidates: list[str] = []

        if isinstance(param.envvar, str):
            candidates.append(param.envvar)
        elif param.envvar is not None:
            candidates.extend(str(item) for item in param.envvar)

        if auto_envvar_prefix and getattr(param, "allow_from_autoenv", True):
            auto_name = f"{auto_envvar_prefix}_{param_name}".replace("-", "_").upper()
            if auto_name not in candidates:
                candidates.append(auto_name)

        source_envvar: str | None = None
        raw_value: str | None = None
        for cand in candidates:
            if cand in environ:
                source_envvar = cand
                raw_value = environ[cand]
                break

        masked = _is_sensitive(param_name, candidates)
        display_value = (
            "***REDACTED***" if (masked and raw_value is not None) else raw_value
        )

        results[param_name] = {
            "source_envvar": source_envvar,
            "value": display_value,
            "masked": masked,
            "candidates": candidates,
        }

    return results
EOF
""",
    )

    task_003 = TaskSpec(
        task_id="click-task-003",
        title="Help Width & Option Collision Auditor",
        target_module="formatting.py",
        difficulty="hard",
        tags=["click", "formatting", "help-text", "harbor-v0.25"],
        instruction_md=f"""# Task: Implement `click.help_audit` Help Text & Option Flag Auditor

Baseline Commit: `{baseline_commit}`
{fmt_context}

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
""",
        test_outputs_py="""import click
from click.help_audit import audit_command_help


def test_clean_cli_passes_help_audit():
    @click.group("app")
    @click.option("--verbose", "-v", is_flag=True, help="Enable verbose logging.")
    def app(verbose):
        \"\"\"Clean CLI application.\"\"\"

    @app.command("run")
    @click.option("--workers", "-w", default=2, help="Number of worker threads.")
    def run(workers):
        \"\"\"Run workload.\"\"\"

    report = audit_command_help(app, width=80)
    assert report["missing_help_options"] == []
    assert report["duplicate_flags"] == []
    assert report["exceeds_width"] is False
    assert report["passed"] is True


def test_detects_missing_help_and_duplicate_flags():
    @click.group("bad")
    @click.option("--verbose", "-v", is_flag=True, help="Verbose output.")
    @click.option("--version-flag", "-v", is_flag=True)
    def bad(verbose, version_flag):
        \"\"\"CLI with defects.\"\"\"

    @bad.command("sub")
    @click.option("--silent", is_flag=True)
    def sub(silent):
        \"\"\"Subcommand.\"\"\"

    report = audit_command_help(bad, width=80)
    assert "bad:version_flag" in report["missing_help_options"]
    assert "bad.sub:silent" in report["missing_help_options"]
    assert "-v" in report["duplicate_flags"]
    assert report["passed"] is False
""",
        solve_sh="""#!/usr/bin/env bash
set -euo pipefail

cat <<'EOF' > /app/src/click/help_audit.py
from __future__ import annotations

import typing as t
from collections import Counter

import click


def _walk_commands(
    cmd: click.Command,
    path: str,
    missing_help: list[str],
    duplicate_flags: set[str],
) -> None:
    flag_counts: Counter[str] = Counter()

    for param in cmd.params:
        if not isinstance(param, click.Option):
            continue

        for flag in (*param.opts, *getattr(param, "secondary_opts", [])):
            flag_counts[flag] += 1

        if getattr(param, "hidden", False):
            continue

        if param.name == "help":
            continue

        if not (param.help or "").strip():
            missing_help.append(f"{path}:{param.name}")

    for flag, count in flag_counts.items():
        if count > 1:
            duplicate_flags.add(flag)

    if isinstance(cmd, click.Group):
        for sub_name in sorted(cmd.commands):
            _walk_commands(
                cmd.commands[sub_name],
                f"{path}.{sub_name}",
                missing_help,
                duplicate_flags,
            )


def audit_command_help(cmd: click.Command, width: int = 80) -> dict[str, t.Any]:
    root_name = cmd.name or "cli"
    missing_help: list[str] = []
    duplicate_flags: set[str] = set()

    _walk_commands(cmd, root_name, missing_help, duplicate_flags)

    with click.Context(cmd, info_name=root_name, terminal_width=width) as ctx:
        rendered = ctx.get_help()

    lines = rendered.splitlines()
    max_line_length = max((len(line) for line in lines), default=0)
    exceeds_width = max_line_length > width

    missing_sorted = sorted(missing_help)
    dups_sorted = sorted(duplicate_flags)

    return {
        "missing_help_options": missing_sorted,
        "duplicate_flags": dups_sorted,
        "max_line_length": max_line_length,
        "exceeds_width": exceeds_width,
        "passed": not missing_sorted and not dups_sorted and not exceeds_width,
    }
EOF
""",
    )

    specs = [task_001, task_002, task_003]
    cfg_tasks = {
        str(entry["id"]): entry
        for entry in (cfg or {}).get("tasks", [])
        if isinstance(entry, dict) and "id" in entry
    }
    for spec in specs:
        override = cfg_tasks.get(spec.task_id)
        if not override:
            continue
        if isinstance(override.get("title"), str) and override["title"]:
            spec.title = override["title"]
        if isinstance(override.get("difficulty"), str) and override["difficulty"]:
            spec.difficulty = override["difficulty"]
        if isinstance(override.get("target_module"), str) and override["target_module"]:
            spec.target_module = override["target_module"]
        if isinstance(override.get("tags"), list) and override["tags"]:
            spec.tags = [str(t) for t in override["tags"]]
    return specs


def render_task_toml(spec: TaskSpec, cfg: dict[str, Any], baseline_commit: str) -> str:
    defaults = cfg["defaults"]
    env = defaults["environment"]
    tags_toml = ", ".join(f'"{tag}"' for tag in spec.tags)
    return f'''version = "{cfg.get("schema_version", "1.0")}"

[metadata]
name = "{spec.task_id}"
title = "{spec.title}"
author_name = "{defaults["author_name"]}"
author_email = "{defaults["author_email"]}"
difficulty = "{spec.difficulty}"
category = "{defaults["category"]}"
tags = [{tags_toml}]
target_repository = "{cfg["repository"]["name"]}"
target_module = "{spec.target_module}"
baseline_commit = "{baseline_commit}"

[verifier]
timeout_sec = {float(defaults["verifier"]["timeout_sec"])}

[agent]
timeout_sec = {float(defaults["agent"]["timeout_sec"])}

[environment]
build_timeout_sec = 600.0
cpus = {int(env["cpus"])}
memory_mb = {int(env["memory_mb"])}
storage_mb = {int(env["storage_mb"])}
allow_internet = {str(bool(env["allow_internet"])).lower()}
'''


def render_dockerfile(base_image: str) -> str:
    return f"""FROM {base_image}

ENV PYTHONDONTWRITEBYTECODE=1 \\
    PYTHONUNBUFFERED=1

WORKDIR /app

RUN apt-get update \\
    && apt-get install -y --no-install-recommends git \\
    && rm -rf /var/lib/apt/lists/*

COPY . /tmp/env_context
RUN if [ -f /tmp/env_context/repo/pyproject.toml ]; then \\
      cp -a /tmp/env_context/repo/. /app/; \\
    else \\
      git clone --depth 1 https://github.com/pallets/click.git /app; \\
    fi \\
    && rm -rf /tmp/env_context \\
    && pip install --no-cache-dir --upgrade pip \\
    && pip install --no-cache-dir -e . pytest
"""


def render_test_sh() -> str:
    return """#!/usr/bin/env bash
set -uo pipefail

mkdir -p /logs/verifier

pytest -v /tests/test_outputs.py
status=$?

if [ "$status" -eq 0 ]; then
  echo "1" > /logs/verifier/reward.txt
else
  echo "0" > /logs/verifier/reward.txt
fi

exit "$status"
"""


def stage_click_repo(repo_root: Path, dest_repo_dir: Path) -> bool:
    """Copy clean pallets/click baseline source files into environment/repo/."""
    src_click = repo_root / "src" / "click"
    pyproject = repo_root / "pyproject.toml"
    if not (src_click.exists() and pyproject.exists()):
        return False

    if dest_repo_dir.exists():
        shutil.rmtree(dest_repo_dir)
    dest_repo_dir.mkdir(parents=True, exist_ok=True)

    shutil.copy2(pyproject, dest_repo_dir / "pyproject.toml")
    shutil.copytree(src_click, dest_repo_dir / "src" / "click")

    for optional_name in (
        "README.md",
        "README.rst",
        "LICENSE.txt",
        "LICENSE.rst",
        "CHANGES.rst",
        "setup.cfg",
    ):
        candidate = repo_root / optional_name
        if candidate.exists():
            shutil.copy2(candidate, dest_repo_dir / optional_name)
    return True


def make_executable(path: Path) -> None:
    mode = path.stat().st_mode
    path.chmod(mode | stat.S_IXUSR | stat.S_IXGRP | stat.S_IXOTH)


def emit_task_package(
    spec: TaskSpec,
    cfg: dict[str, Any],
    repo_root: Path,
    tasks_dir: Path,
    baseline_commit: str,
    stage_repo: bool,
) -> Path:
    task_dir = tasks_dir / spec.task_id
    env_dir = task_dir / "environment"
    tests_dir = task_dir / "tests"
    solution_dir = task_dir / "solution"

    for d in (env_dir, tests_dir, solution_dir):
        d.mkdir(parents=True, exist_ok=True)

    (task_dir / "instruction.md").write_text(spec.instruction_md, encoding="utf-8")
    (task_dir / "task.toml").write_text(
        render_task_toml(spec, cfg, baseline_commit), encoding="utf-8"
    )
    (env_dir / "Dockerfile").write_text(
        render_dockerfile(cfg["defaults"]["environment"]["base_image"]),
        encoding="utf-8",
    )

    if stage_repo:
        stage_click_repo(repo_root, env_dir / "repo")

    test_sh_path = tests_dir / "test.sh"
    test_sh_path.write_text(render_test_sh(), encoding="utf-8")
    make_executable(test_sh_path)

    (tests_dir / "test_outputs.py").write_text(spec.test_outputs_py, encoding="utf-8")

    solve_sh_path = solution_dir / "solve.sh"
    solve_sh_path.write_text(spec.solve_sh, encoding="utf-8")
    make_executable(solve_sh_path)

    return task_dir


def validate_task_package(task_dir: Path) -> list[str]:
    errors: list[str] = []
    required_files = [
        "instruction.md",
        "task.toml",
        "environment/Dockerfile",
        "tests/test.sh",
        "tests/test_outputs.py",
        "solution/solve.sh",
    ]
    for rel in required_files:
        p = task_dir / rel
        if not p.exists() or p.stat().st_size == 0:
            errors.append(f"Missing or empty required file: {p}")

    toml_path = task_dir / "task.toml"
    if toml_path.exists():
        try:
            parsed = tomllib.loads(toml_path.read_text(encoding="utf-8"))
            for section in ("metadata", "verifier", "agent", "environment"):
                if section not in parsed:
                    errors.append(f"{toml_path}: missing [{section}] section")
            meta = parsed.get("metadata", {})
            if isinstance(meta, dict):
                for key in ("difficulty", "category"):
                    if not meta.get(key):
                        errors.append(f"{toml_path}: [metadata] missing '{key}'")
        except tomllib.TOMLDecodeError as exc:
            errors.append(f"{toml_path}: invalid TOML ({exc})")

    dockerfile_path = task_dir / "environment" / "Dockerfile"
    if dockerfile_path.exists():
        df_text = dockerfile_path.read_text(encoding="utf-8")
        for needle in ("WORKDIR /app", "pip install", "-e .", "pytest"):
            if needle not in df_text:
                errors.append(f"{dockerfile_path}: missing '{needle}'")

    test_sh_path = task_dir / "tests" / "test.sh"
    if test_sh_path.exists():
        tsh_text = test_sh_path.read_text(encoding="utf-8")
        for needle in ("pytest", "/logs/verifier/reward.txt"):
            if needle not in tsh_text:
                errors.append(f"{test_sh_path}: missing '{needle}'")

    test_py = task_dir / "tests" / "test_outputs.py"
    if test_py.exists():
        try:
            ast.parse(test_py.read_text(encoding="utf-8"), filename=str(test_py))
        except SyntaxError as exc:
            errors.append(f"{test_py}: Python syntax error ({exc})")

    for script_rel in ("tests/test.sh", "solution/solve.sh"):
        sp = task_dir / script_rel
        if sp.exists():
            if not os.access(sp, os.X_OK):
                errors.append(f"{sp}: script must be executable (+x)")
            check = subprocess.run(
                ["bash", "-n", str(sp)], capture_output=True, text=True
            )
            if check.returncode != 0:
                errors.append(f"{sp}: bash syntax error ({check.stderr.strip()})")

    return errors


def main() -> int:
    parser = argparse.ArgumentParser(
        description="Generate and validate Harbor v0.25.x task packages for pallets/click."
    )
    parser.add_argument(
        "--config",
        default="task_pipeline/config.yaml",
        help="Path to pipeline YAML config.",
    )
    parser.add_argument(
        "--repo-root",
        default=".",
        help="Path to the pallets/click repository root.",
    )
    parser.add_argument(
        "--output-dir",
        default=None,
        help="Override output tasks directory (defaults to config output.tasks_dir).",
    )
    parser.add_argument(
        "--validate-only",
        action="store_true",
        help="Validate existing task packages without regenerating.",
    )
    args = parser.parse_args()

    repo_root = Path(args.repo_root).resolve()
    cfg = load_config((repo_root / args.config).resolve() if not Path(args.config).is_absolute() else Path(args.config))

    tasks_dir = Path(args.output_dir or cfg["output"]["tasks_dir"])
    if not tasks_dir.is_absolute():
        tasks_dir = repo_root / tasks_dir

    source_dir = repo_root / cfg["repository"]["source_dir"]
    baseline_commit = get_baseline_commit(
        repo_root, cfg["repository"].get("baseline_ref", "HEAD")
    )
    summaries = analyze_click_source(source_dir)

    if not args.validate_only:
        tasks_dir.mkdir(parents=True, exist_ok=True)
        specs = build_task_specs(summaries, baseline_commit, cfg=cfg)
        stage_repo = bool(cfg["output"].get("stage_repo", True))

        generated_dirs: list[Path] = []
        for spec in specs:
            generated_dirs.append(
                emit_task_package(
                    spec=spec,
                    cfg=cfg,
                    repo_root=repo_root,
                    tasks_dir=tasks_dir,
                    baseline_commit=baseline_commit,
                    stage_repo=stage_repo,
                )
            )

        manifest = {
            "harbor_version": cfg["harbor_version"],
            "repository": cfg["repository"]["name"],
            "baseline_commit": baseline_commit,
            "source_modules_analyzed": len(summaries),
            "modules": [asdict(s) for s in summaries],
            "generated_tasks": [d.name for d in generated_dirs],
        }
        (tasks_dir / "analysis_manifest.json").write_text(
            json.dumps(manifest, indent=2) + "\n", encoding="utf-8"
        )
        print(
            f"Generated {len(generated_dirs)} Harbor v0.25.x tasks in {tasks_dir} "
            f"(analyzed {len(summaries)} modules in {source_dir}, baseline={baseline_commit})."
        )

    # Validate all task directories under tasks_dir
    all_errors: list[str] = []
    task_dirs = sorted(p for p in tasks_dir.iterdir() if p.is_dir() and (p / "task.toml").exists())
    if not task_dirs:
        print(f"No Harbor task directories found under {tasks_dir}", file=sys.stderr)
        return 1

    for td in task_dirs:
        errs = validate_task_package(td)
        if errs:
            all_errors.extend(errs)
        else:
            print(f"[PASS] Validated Harbor package: {td.name}")

    if all_errors:
        for err in all_errors:
            print(f"[FAIL] {err}", file=sys.stderr)
        return 1

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
