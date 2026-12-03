#!/usr/bin/env bash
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
