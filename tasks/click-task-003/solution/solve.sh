#!/usr/bin/env bash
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
