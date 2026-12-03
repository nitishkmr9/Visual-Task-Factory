import {
  BatchGenerationConfig,
  ChartType,
  Difficulty,
  RejectedCandidate,
  VisualTask,
} from "../types/factory";
import { renderChartToCanvas } from "./chartRenderer";
import { generateQuestionFromSpec } from "./questionGenerator";
import { createRng, generateChartSpec } from "./specGenerator";
import { validateTaskCandidate } from "./validator";

export interface BatchResult {
  tasks: VisualTask[];
  rejected: RejectedCandidate[];
  totalAttempted: number;
  durationMs: number;
}

function pickDifficulty(
  rng: () => number,
  mix: BatchGenerationConfig["difficultyMix"]
): Difficulty {
  const r = rng();
  if (mix === "easy_heavy") {
    return r < 0.55 ? "easy" : r < 0.85 ? "medium" : "hard";
  }
  if (mix === "hard_heavy") {
    return r < 0.2 ? "easy" : r < 0.55 ? "medium" : "hard";
  }
  return r < 0.34 ? "easy" : r < 0.68 ? "medium" : "hard";
}

export function generateTaskBatch(config: BatchGenerationConfig): BatchResult {
  const startedAt = performance.now();
  const tasks: VisualTask[] = [];
  const rejected: RejectedCandidate[] = [];
  const rng = createRng(104729 + config.seedOffset * 97);

  const chartTypes: ChartType[] =
    config.chartTypes.length > 0 ? config.chartTypes : ["bar", "line", "pie"];

  let attempt = 0;
  const maxAttempts = config.count * 3;

  while (tasks.length < config.count && attempt < maxAttempts) {
    attempt++;
    const seed = config.seedOffset * 10000 + attempt * 137 + Math.floor(rng() * 100);
    const chartType = chartTypes[(attempt - 1) % chartTypes.length];
    const difficulty = pickDifficulty(rng, config.difficultyMix);

    // Intentionally sample occasional edge cases so the validation gates demonstrate real filtering
    let edgeMode: "none" | "near_tie" | "unlabeled_pie" = "none";
    if (attempt % 9 === 0 && chartType === "pie") {
      edgeMode = "unlabeled_pie";
    } else if (attempt % 11 === 0) {
      edgeMode = "near_tie";
    }

    const spec = generateChartSpec(seed, chartType, difficulty, edgeMode);
    const { imageDataUrl, geometry } = renderChartToCanvas(spec);
    const generatedQ = generateQuestionFromSpec(spec);
    const validation = validateTaskCandidate(spec, generatedQ, geometry);

    if (!validation.passed) {
      rejected.push({
        id: `cand_${String(attempt).padStart(3, "0")}`,
        chartType: spec.chartType,
        title: spec.title,
        question: generatedQ.question,
        primarySkill: generatedQ.primarySkill,
        difficulty: spec.difficulty,
        clutterLevel: spec.clutterLevel,
        reason: validation.checks.rejectionReason || "Failed verification gate",
        failedGate: validation.failedGate || "ambiguity",
      });
      continue;
    }

    const taskIndex = tasks.length + 1;
    const id = `vtf_${String(taskIndex).padStart(3, "0")}`;
    tasks.push({
      id,
      imagePath: `images/${id}.png`,
      imageDataUrl,
      question: generatedQ.question,
      templateId: generatedQ.templateId,
      templateParams: generatedQ.templateParams,
      referenceAnswer: generatedQ.referenceAnswer,
      numericAnswer: generatedQ.numericAnswer,
      answerType: generatedQ.answerType,
      derivation: generatedQ.derivation,
      skillTags: generatedQ.skillTags,
      primarySkill: generatedQ.primarySkill,
      difficulty: spec.difficulty,
      clutterLevel: spec.clutterLevel,
      spec,
      geometry,
      verificationStatus: "verified",
      verificationChecks: validation.checks,
    });
  }

  return {
    tasks,
    rejected,
    totalAttempted: attempt,
    durationMs: Math.round(performance.now() - startedAt),
  };
}
