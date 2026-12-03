PYTHON ?= python3
HARBOR ?= harbor
AGENT ?= oracle

.PHONY: install generate validate harbor-oracle harbor-run clean

install:
	$(PYTHON) -m pip install --upgrade pip
	$(PYTHON) -m pip install -r task_pipeline/requirements.txt

generate:
	$(PYTHON) task_pipeline/generate_tasks.py --config task_pipeline/config.yaml --repo-root .

validate:
	$(PYTHON) task_pipeline/generate_tasks.py --config task_pipeline/config.yaml --repo-root . --validate-only

harbor-oracle: generate
	@for dir in tasks/click-task-*; do \
		echo "Running Harbor oracle check on $$dir"; \
		$(HARBOR) run -p "$$dir" --agent oracle; \
	done

harbor-run: generate
	@if [ -z "$(MODEL)" ]; then \
		echo "Usage: make harbor-run AGENT=<agent> MODEL=<model>"; \
		exit 1; \
	fi
	$(HARBOR) run -p tasks --agent "$(AGENT)" --model "$(MODEL)"

clean:
	rm -rf tasks/click-task-* tasks/analysis_manifest.json
