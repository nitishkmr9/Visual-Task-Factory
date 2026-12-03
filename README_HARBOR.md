# Harbor v0.25.x Benchmark Pipeline (`pallets/click`)

This directory adds a reproducible **Harbor v0.25.x** (`harborframework.com`) task-generation and verification pipeline for `pallets/click` without modifying any baseline `src/click` or `tests/` source files.

## Directory Layout

- `task_pipeline/config.yaml` — Pipeline defaults (schema `1.0`, Harbor `0.25.x`, container CPU/RAM/timeouts, target repository metadata).
- `task_pipeline/requirements.txt` — Pinned dependencies (`harbor>=0.25.0,<0.26.0`, `pytest>=8.0.0`, `pyyaml>=6.0.1`).
- `task_pipeline/generate_tasks.py` — AST analyzer for `src/click/*.py`, Harbor package emitter, baseline repo stager, and structural validator.
- `tasks/click-task-001/` — Command Tree Introspection (`click.introspect`).
- `tasks/click-task-002/` — Hierarchical Envvar Resolution & Secret Masking (`click.env_utils`).
- `tasks/click-task-003/` — Help Width & Option Collision Auditor (`click.help_audit`).
- `scripts/run_pipeline.sh` & `Makefile` — One-command task generation, validation, and `harbor run` execution.

## 1. Lock the Baseline Commit

Before generating or running tasks, verify your `pallets/click` working tree is clean and record the exact baseline commit SHA:

```bash
git status
git rev-parse HEAD > .harbor_baseline_commit
```

When `task_pipeline/generate_tasks.py` runs inside your `pallets/click` fork:
1. It automatically records `git rev-parse HEAD` into every `task.toml` (`baseline_commit`) and `instruction.md`.
2. It snapshots the clean baseline `src/click/` and `pyproject.toml` into each task's `environment/repo/` directory so `environment/Dockerfile` builds hermetically against that exact baseline commit.
3. All existing `src/click/` and `tests/` files in the repository root remain untouched; solutions only run inside isolated containers via `solution/solve.sh`.

## 2. Install Pipeline Dependencies

```bash
python3 -m venv .venv
source .venv/bin/activate
make install
# or: pip install -r task_pipeline/requirements.txt
```

## 3. Generate & Validate Task Packages

```bash
make generate
# or directly:
python3 task_pipeline/generate_tasks.py --config task_pipeline/config.yaml --repo-root .
```

To validate existing task packages without regenerating:

```bash
make validate
```

The validator checks:
- Required Harbor v0.25.x layout (`instruction.md`, `task.toml`, `environment/Dockerfile`, `tests/test.sh`, `tests/test_outputs.py`, `solution/solve.sh`).
- Valid TOML syntax (`version = "1.0"`, `[metadata]`, `[verifier]`, `[agent]`, `[environment]`).
- Valid Python syntax in `tests/test_outputs.py`.
- Executable permissions (`+x`) and valid `bash -n` syntax on `tests/test.sh` and `solution/solve.sh`.

## 4. Run Harbor v0.25.x Verification Locally

Ensure Docker is running, then verify every task package against its oracle solution (`solution/solve.sh`):

```bash
# Run oracle verification across all generated tasks
./scripts/run_pipeline.sh

# Or run a single task package
./scripts/run_pipeline.sh click-task-001
# equivalent to:
harbor run -p tasks/click-task-001 --agent oracle
```

Each container executes `tests/test.sh`, runs `pytest -v /tests/test_outputs.py`, and writes `1` (pass) or `0` (fail) to `/logs/verifier/reward.txt`.

To evaluate an external coding agent across the generated suite:

```bash
make harbor-run AGENT=claude-code MODEL=anthropic/claude-sonnet-4-5
```
