# Visual Task Factory

An automated synthetic benchmark pipeline that generates chart images, visual-understanding questions, and independently verified reference answers to evaluate frontier multimodal models.

## Why Chart-Understanding Errors Matter

In financial disclosures, clinical dashboards, policy briefs, and scientific publications, quantitative claims are frequently communicated exclusively through charts. When a multimodal model misreads a bar height by 10%, confuses a secondary reference line for a data series, or drops a negative sign in a period-over-period difference calculation, downstream automated workflows inherit silent numerical errors.

Because synthetic charts are generated from structured ground-truth specs rather than scraped from noisy web images, **every reference answer is known exactly by construction**—making it possible to isolate visual perception errors from language reasoning errors across chart types, difficulty tiers, and clutter levels.

## Pipeline Architecture

1. **Spec Generator**: Samples structured chart specifications (`bar`, `line`, `pie`, `scatter`) across realistic domains (quarterly revenue, clinical metrics, energy mix, SaaS telemetry, supply chain). Controls categories, scales, palettes, fonts, gridlines, legends, distractors (threshold lines, decoy series, watermark annotations), difficulty (`easy`, `medium`, `hard`), and visual clutter (`low`, `medium`, `high`).
2. **Deterministic Renderer**: Draws high-resolution PNG charts directly from the structured specification while recording exact pixel bounding boxes for bars, vertices, slices, axis ticks, and text labels.
3. **Question Generator**: Instantiates parameterized templates covering seven core visual skills:
   - `value_reading`
   - `comparison`
   - `arithmetic`
   - `trend`
   - `counting`
   - `occlusion`
   - `distractor_handling`
4. **Independent Reference Answer & Validation**:
   - **By-construction ground truth**: Answers are computed deterministically from the raw spec JSON—never produced by an LLM.
   - **Sufficiency gate**: Verifies that every asked value or comparison is unambiguously recoverable from visible visual evidence (e.g., visible tick resolution or data labels).
   - **Independent deterministic recomputation**: A separate verifier module recomputes answers from raw spec primitives and checks alignment.
   - **Chart-parsing geometry cross-check**: Reverse-maps rendered pixel geometries (bar heights, line y-coordinates, pie sweep angles) back to data space and enforces `< 1.0%` reconstruction error.
   - **Ambiguity rejection**: Automatically discards near-ties (`< 4%` separation on argmax/comparison tasks), overlapping text bounding boxes, or clipped labels before admitting items to the final batch.
   - **Human-review sample**: Supports auditing a stratified subset (`Approved` / `Flagged`) directly inside the dashboard.
5. **Evaluation Harness & Error Analysis**:
   - Sends `(image, question)` pairs to multimodal models (live Gemini API via `/api/evaluate` and comparative benchmark baselines).
   - Auto-grades responses using normalized exact string match plus numeric tolerance (`±2%` relative or `±0.5` unit).
   - Aggregates accuracy across chart type, skill tag, difficulty, and clutter level, and surfaces concrete failure modes (`tallest_bar_error`, `difference_arithmetic`, `dual_axis_confusion`, `distractor_misread`, `legend_swap`, `axis_scale_misread`).

## Export Format

Exported batches produce a ZIP bundle containing:
- `images/task_001.png` ... `images/task_050.png`
- `tasks.jsonl` with one JSON object per line (`id`, `image_path`, `question`, `reference_answer`, `skill_tags`, `difficulty`, `clutter_level`, `spec`, `verification_status`, `verification_checks`).
