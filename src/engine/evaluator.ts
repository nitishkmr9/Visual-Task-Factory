import {
  FailureMode,
  ModelDefinition,
  TaskEvaluationResult,
  VisualTask,
} from "../types/factory";
import { createRng } from "./specGenerator";

export const AVAILABLE_MODELS: ModelDefinition[] = [
  {
    id: "gemini-4-hydrogen",
    name: "Gemini 4 Hydrogen",
    provider: "Google DeepMind",
    mode: "live_api",
    description: "Multimodal frontier reasoning model evaluated live via /api/evaluate",
  },
  {
    id: "gemini-3.1-flash-lite",
    name: "Gemini 3.1 Flash Lite",
    provider: "Google DeepMind",
    mode: "live_api",
    description: "Low-latency multimodal vision model evaluated live via /api/evaluate",
  },
  {
    id: "baseline-vision-7b",
    name: "Vision-7B Baseline (Sim)",
    provider: "Simulated Baseline",
    mode: "benchmark_baseline",
    description: "Simulated open-weight VLM baseline showing typical arithmetic & clutter errors",
  },
  {
    id: "baseline-ocr-hybrid",
    name: "Chart-OCR Hybrid (Sim)",
    provider: "Simulated Baseline",
    mode: "benchmark_baseline",
    description: "Simulated OCR + rule parser baseline vulnerable to occlusion & decoy series",
  },
];

function normalizeText(str: string): string {
  return str
    .toLowerCase()
    .replace(/[%$,]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function extractNumericFromPrediction(predictedAnswer: string, task: VisualTask): number | null {
  let cleaned = predictedAnswer.replace(/,/g, "");

  // Strip known category labels (e.g. "Q1", "Wk 3", "2024") so digits inside category names aren't misread as values
  const labelsToStrip = task.spec.data
    .map((d) => d.label)
    .sort((a, b) => b.length - a.length);
  for (const label of labelsToStrip) {
    if (!label) continue;
    const re = new RegExp(`\\b${escapeRegExp(label)}\\b`, "gi");
    cleaned = cleaned.replace(re, " ");
  }

  // Also strip unit tokens like "v4" or "FY26"
  cleaned = cleaned.replace(/\b(fy\d+|v\d+)\b/gi, " ");

  const matches = cleaned.match(/-?\d+(\.\d+)?/g);
  if (!matches || matches.length === 0) return null;

  // For composite answers, the target numeric value is typically the last extracted number
  const chosen = task.answerType === "composite" ? matches[matches.length - 1] : matches[0];
  const parsed = Number(chosen);
  return Number.isFinite(parsed) ? parsed : null;
}

export function gradePrediction(
  task: VisualTask,
  predictedAnswer: string,
  tolerancePct = 2.5
): {
  exactMatch: boolean;
  toleranceMatch: boolean;
  numericErrorPct: number | null;
  failureMode: FailureMode;
} {
  const normPred = normalizeText(predictedAnswer);
  const normRef = normalizeText(task.referenceAnswer);

  if (normPred === normRef) {
    return {
      exactMatch: true,
      toleranceMatch: true,
      numericErrorPct: 0,
      failureMode: "none",
    };
  }

  let toleranceMatch = false;
  let numericErrorPct: number | null = null;

  if (task.answerType === "categorical") {
    toleranceMatch =
      normPred.length > 0 &&
      (normPred.includes(normRef) || normRef.includes(normPred));
  } else if (task.numericAnswer !== null) {
    const predNum = extractNumericFromPrediction(predictedAnswer, task);
    if (predNum !== null) {
      const denom = Math.max(1, Math.abs(task.numericAnswer));
      const errPct = (Math.abs(predNum - task.numericAnswer) / denom) * 100;
      numericErrorPct = Number(errPct.toFixed(2));

      const numericOk =
        errPct <= tolerancePct || Math.abs(predNum - task.numericAnswer) <= 0.5;

      if (task.templateId === "trend_direction_delta") {
        const expectedDir =
          task.numericAnswer > 0
            ? "increasing"
            : task.numericAnswer < 0
            ? "decreasing"
            : "flat";
        const oppositeDir =
          expectedDir === "increasing"
            ? "decreasing"
            : expectedDir === "decreasing"
            ? "increasing"
            : "";
        const dirOk =
          normPred.includes(expectedDir) &&
          (!oppositeDir || !normPred.includes(oppositeDir));
        // If prediction omitted sign on negative delta (e.g. "Decreasing (18 pts)"), compare magnitude too when direction matches
        const absErrPct =
          (Math.abs(Math.abs(predNum) - Math.abs(task.numericAnswer)) / denom) * 100;
        toleranceMatch =
          dirOk &&
          (numericOk ||
            absErrPct <= tolerancePct ||
            Math.abs(Math.abs(predNum) - Math.abs(task.numericAnswer)) <= 0.5);
      } else if (task.answerType === "composite") {
        const expectedCat = String(
          task.templateParams.topLabel ||
            task.templateParams.lowestLabel ||
            ""
        ).toLowerCase();
        const catOk = expectedCat ? normPred.includes(expectedCat) : true;
        toleranceMatch = numericOk && catOk;
      } else {
        toleranceMatch = numericOk;
      }
    }
  }

  if (toleranceMatch) {
    return {
      exactMatch: false,
      toleranceMatch: true,
      numericErrorPct,
      failureMode: "none",
    };
  }

  let failureMode: FailureMode = "axis_scale_misread";
  if (task.templateId === "tallest_and_margin" || task.templateId === "pie_largest_share") {
    failureMode = "tallest_bar_error";
  } else if (task.templateId === "sum_two" || task.templateId === "difference_two") {
    failureMode = "difference_arithmetic";
  } else if (task.templateId === "distractor_primary_max") {
    failureMode = task.spec.distractors.decoySeries
      ? "dual_axis_confusion"
      : "distractor_misread";
  } else if (task.templateId === "trend_direction_delta") {
    failureMode = "trend_reversal";
  } else if (task.templateId === "occlusion_value") {
    failureMode = "occlusion_miss";
  } else if (task.templateId === "count_above_threshold") {
    failureMode = "distractor_misread";
  }

  return {
    exactMatch: false,
    toleranceMatch: false,
    numericErrorPct,
    failureMode,
  };
}

export async function evaluateTaskLive(
  task: VisualTask,
  modelId: string,
  tolerancePct = 2.5,
  signal?: AbortSignal
): Promise<TaskEvaluationResult> {
  const timeoutController = new AbortController();
  let timedOut = false;
  const timeoutId = window.setTimeout(() => {
    timedOut = true;
    timeoutController.abort();
  }, 50000);

  const onParentAbort = () => timeoutController.abort();
  if (signal) {
    if (signal.aborted) {
      window.clearTimeout(timeoutId);
      throw new DOMException("Aborted", "AbortError");
    }
    signal.addEventListener("abort", onParentAbort, { once: true });
  }

  let res: Response;
  try {
    res = await fetch("/api/evaluate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal: timeoutController.signal,
      body: JSON.stringify({
        imageBase64: task.imageDataUrl,
        question: task.question,
        modelId,
        expectedFormat:
          task.answerType === "numeric"
            ? `number with unit (${task.spec.unit})`
            : task.answerType === "categorical"
            ? "exact category label"
            : "category and value/difference",
      }),
    });
  } catch (err: unknown) {
    if (timedOut) {
      throw new Error("Live evaluation request timed out after 50s.");
    }
    throw err;
  } finally {
    window.clearTimeout(timeoutId);
    signal?.removeEventListener("abort", onParentAbort);
  }

  const rawText = await res.text();
  let payload: {
    error?: string;
    answer?: string;
    reasoning?: string;
    latencyMs?: number;
  } = {};
  if (rawText) {
    try {
      payload = JSON.parse(rawText) as typeof payload;
    } catch {
      payload = { error: rawText.slice(0, 240) };
    }
  }

  if (!res.ok) {
    throw new Error(payload?.error || `HTTP ${res.status} from /api/evaluate`);
  }

  const predictedAnswer = String(payload.answer ?? "").trim();
  const graded = gradePrediction(task, predictedAnswer, tolerancePct);

  return {
    taskId: task.id,
    modelId,
    predictedAnswer,
    reasoning: payload.reasoning,
    exactMatch: graded.exactMatch,
    toleranceMatch: graded.toleranceMatch,
    numericErrorPct: graded.numericErrorPct,
    failureMode: graded.failureMode,
    latencyMs: Number(payload.latencyMs || 0),
    evaluatedAt: new Date().toISOString(),
    isLiveApi: true,
  };
}

export function runSimulatedBaseline(
  tasks: VisualTask[],
  modelId: string,
  tolerancePct = 2.5
): TaskEvaluationResult[] {
  const isHybridOcr = modelId === "baseline-ocr-hybrid";
  const isHydrogenPreview = modelId === "gemini-4-hydrogen";
  const isFlashLitePreview = modelId === "gemini-3.1-flash-lite";

  return tasks.map((task, idx) => {
    const rng = createRng(task.spec.seed * 19 + idx * 7 + modelId.length * 131);

    let passProb = isHydrogenPreview
      ? 0.91
      : isFlashLitePreview
      ? 0.85
      : isHybridOcr
      ? 0.69
      : 0.74;

    if (task.difficulty === "medium") passProb -= 0.06;
    if (task.difficulty === "hard") passProb -= 0.14;
    if (task.clutterLevel === "high") passProb -= isHybridOcr ? 0.16 : 0.08;
    if (task.primarySkill === "arithmetic") passProb -= 0.09;
    if (task.primarySkill === "distractor_handling") passProb -= isHybridOcr ? 0.18 : 0.09;
    if (task.primarySkill === "occlusion") passProb -= isHybridOcr ? 0.15 : 0.06;
    if (task.spec.chartType === "pie" && task.primarySkill === "comparison") passProb += 0.04;

    const passes = rng() < Math.max(0.25, Math.min(0.97, passProb));
    let predictedAnswer = task.referenceAnswer;
    let reasoning = "Visual reading aligned with axis scale and category labels.";

    if (!passes) {
      const sortedDesc = [...task.spec.data].sort((a, b) => b.value - a.value);
      if (task.templateId === "tallest_and_margin" && sortedDesc.length >= 2) {
        const wrongDiff = Math.max(
          1,
          sortedDesc[0].value - sortedDesc[1].value + (rng() > 0.5 ? 6 : -4)
        );
        const wrongCat =
          rng() > 0.65 && sortedDesc[1] ? sortedDesc[1].label : sortedDesc[0].label;
        predictedAnswer = `${wrongCat} by ${wrongDiff} ${task.spec.unit}`;
        reasoning = "Misestimated top bar gap against gridline.";
      } else if (task.templateId === "sum_two" || task.templateId === "difference_two") {
        const base = task.numericAnswer ?? 40;
        const offset = Math.round(base * (0.12 + rng() * 0.14));
        predictedAnswer = `${base + (rng() > 0.5 ? offset : -offset)} ${task.spec.unit}`;
        reasoning = "Arithmetic slip when combining extracted bar values.";
      } else if (
        task.templateId === "distractor_primary_max" &&
        task.spec.distractors.decoySeries
      ) {
        const second = sortedDesc[1] ?? sortedDesc[0];
        const decoyMax = Math.max(...task.spec.distractors.decoySeries.values);
        predictedAnswer = `${second.label} (${decoyMax} ${task.spec.unit})`;
        reasoning = "Confused secondary decoy series values with primary series.";
      } else if (task.templateId === "trend_direction_delta") {
        const base = Math.abs(task.numericAnswer ?? 15);
        predictedAnswer = `${(task.numericAnswer ?? 1) >= 0 ? "Decreasing" : "Increasing"} (${base} ${task.spec.unit})`;
        reasoning = "Reversed start-to-end slope direction.";
      } else if (task.templateId === "count_above_threshold") {
        const base = task.numericAnswer ?? 2;
        predictedAnswer = `${Math.max(0, base + (rng() > 0.5 ? 1 : -1))}`;
        reasoning = "Misclassified bar near dashed threshold line.";
      } else if (task.numericAnswer !== null) {
        const delta = Math.max(3, Math.round(task.numericAnswer * 0.14));
        predictedAnswer = `${task.numericAnswer + (rng() > 0.5 ? delta : -delta)}${task.spec.unit === "%" ? "%" : ` ${task.spec.unit}`}`;
        reasoning = "Read neighboring gridline instead of exact height.";
      } else {
        predictedAnswer = sortedDesc[1]?.label ?? task.spec.data[0].label;
        reasoning = "Selected adjacent category label.";
      }
    }

    const graded = gradePrediction(task, predictedAnswer, tolerancePct);
    const baseLatency = isHydrogenPreview
      ? 640
      : isFlashLitePreview
      ? 390
      : isHybridOcr
      ? 280
      : 510;

    return {
      taskId: task.id,
      modelId,
      predictedAnswer,
      reasoning,
      exactMatch: graded.exactMatch,
      toleranceMatch: graded.toleranceMatch,
      numericErrorPct: graded.numericErrorPct,
      failureMode: graded.failureMode,
      latencyMs: Math.round(baseLatency + rng() * 240),
      evaluatedAt: new Date().toISOString(),
      isLiveApi: false,
    };
  });
}
