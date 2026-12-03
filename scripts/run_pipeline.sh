#!/usr/bin/env bash
set -euo pipefail

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$REPO_ROOT"

AGENT="${HARBOR_AGENT:-oracle}"
MODEL="${HARBOR_MODEL:-}"
TASK_ID="${1:-}"

echo "==> Locking baseline commit"
if [ -d ".git" ]; then
  BASELINE_SHA="$(git rev-parse HEAD)"
  echo "Baseline commit SHA: $BASELINE_SHA"
else
  echo "Warning: .git directory not found; using uncommitted-baseline"
fi

echo "==> Generating and validating Harbor v0.25.x task packages"
python3 task_pipeline/generate_tasks.py \
  --config task_pipeline/config.yaml \
  --repo-root "$REPO_ROOT"

if ! command -v harbor >/dev/null 2>&1; then
  echo "Harbor CLI not found in PATH. Install dependencies with:"
  echo "  python3 -m pip install -r task_pipeline/requirements.txt"
  exit 0
fi

echo "==> Running Harbor v0.25.x verification (agent=$AGENT)"
if [ -n "$TASK_ID" ]; then
  TARGET_PATH="tasks/${TASK_ID}"
  if [ -n "$MODEL" ]; then
    harbor run -p "$TARGET_PATH" --agent "$AGENT" --model "$MODEL"
  else
    harbor run -p "$TARGET_PATH" --agent "$AGENT"
  fi
else
  for task_dir in tasks/click-task-*; do
    [ -d "$task_dir" ] || continue
    echo "---> Verifying $task_dir"
    if [ -n "$MODEL" ]; then
      harbor run -p "$task_dir" --agent "$AGENT" --model "$MODEL"
    else
      harbor run -p "$task_dir" --agent "$AGENT"
    fi
  done
fi
