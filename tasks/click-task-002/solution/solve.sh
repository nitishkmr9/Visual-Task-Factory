#!/usr/bin/env bash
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
