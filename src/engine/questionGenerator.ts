import {
  ChartSpec,
  QuestionTemplateId,
  SkillTag,
} from "../types/factory";
import { createRng } from "./specGenerator";

export interface GeneratedQuestion {
  question: string;
  templateId: QuestionTemplateId;
  templateParams: Record<string, string | number>;
  referenceAnswer: string;
  numericAnswer: number | null;
  answerType: "numeric" | "categorical" | "composite";
  derivation: string;
  skillTags: SkillTag[];
  primarySkill: SkillTag;
}

export function generateQuestionFromSpec(spec: ChartSpec): GeneratedQuestion {
  const rng = createRng(spec.seed * 31 + 7);
  const data = spec.data;

  // Choose candidate skills compatible with chart type and distractors
  const candidates: QuestionTemplateId[] = [];

  if (spec.chartType === "pie") {
    candidates.push("pie_largest_share", "exact_value", "sum_two", "difference_two");
  } else if (spec.chartType === "scatter") {
    candidates.push("scatter_max_y", "exact_value", "difference_two");
    if (spec.distractors.thresholdLine) candidates.push("count_above_threshold");
  } else {
    candidates.push(
      "exact_value",
      "tallest_and_margin",
      "lowest_category",
      "sum_two",
      "difference_two"
    );
    if (spec.chartType === "line") {
      candidates.push("trend_direction_delta");
    }
    if (spec.distractors.thresholdLine) {
      candidates.push("count_above_threshold");
    }
    if (spec.distractors.decoySeries) {
      candidates.push("distractor_primary_max");
    }
    if (spec.distractors.calloutTargetIndex !== undefined) {
      candidates.push("occlusion_value");
    }
  }

  // Bias toward rich skills on medium/hard
  let templateId = candidates[Math.floor(rng() * candidates.length)];
  if (spec.difficulty === "hard" && spec.distractors.decoySeries && rng() > 0.45) {
    templateId = "distractor_primary_max";
  } else if (
    spec.difficulty === "medium" &&
    spec.distractors.thresholdLine &&
    rng() > 0.55
  ) {
    templateId = "count_above_threshold";
  }

  const sortedDesc = [...data].sort((a, b) => b.value - a.value);
  const sortedAsc = [...data].sort((a, b) => a.value - b.value);

  switch (templateId) {
    case "exact_value": {
      const idx = Math.floor(rng() * data.length);
      const item = data[idx];
      return {
        question: `What is the ${spec.seriesName} value for ${item.label} in "${spec.title}"?`,
        templateId,
        templateParams: { targetLabel: item.label },
        referenceAnswer: `${item.value}${spec.unit === "%" ? "%" : ` ${spec.unit}`}`,
        numericAnswer: item.value,
        answerType: "numeric",
        derivation: `Direct lookup: data[${idx}] (${item.label}) = ${item.value} ${spec.unit}`,
        skillTags: ["value_reading"],
        primarySkill: "value_reading",
      };
    }

    case "tallest_and_margin": {
      const top = sortedDesc[0];
      const second = sortedDesc[1];
      const diff = top.value - second.value;
      return {
        question: `Which category is highest in "${spec.title}", and by how much compared to the second highest?`,
        templateId,
        templateParams: { topLabel: top.label, secondLabel: second.label },
        referenceAnswer: `${top.label} by ${diff}${spec.unit === "%" ? "%" : ` ${spec.unit}`}`,
        numericAnswer: diff,
        answerType: "composite",
        derivation: `max(${top.label}=${top.value}) - second(${second.label}=${second.value}) = ${diff} ${spec.unit}`,
        skillTags: ["comparison", "arithmetic"],
        primarySkill: "comparison",
      };
    }

    case "lowest_category": {
      const low = sortedAsc[0];
      return {
        question: `Which category has the lowest value in "${spec.title}"?`,
        templateId,
        templateParams: { lowestLabel: low.label },
        referenceAnswer: low.label,
        numericAnswer: null,
        answerType: "categorical",
        derivation: `argmin(data) = ${low.label} (${low.value} ${spec.unit})`,
        skillTags: ["comparison"],
        primarySkill: "comparison",
      };
    }

    case "sum_two": {
      const idxA = 0;
      const idxB = Math.min(2, data.length - 1);
      const a = data[idxA];
      const b = data[idxB];
      const total = a.value + b.value;
      return {
        question: `What is the combined sum of ${a.label} and ${b.label}?`,
        templateId,
        templateParams: { indexA: idxA, indexB: idxB },
        referenceAnswer: `${total}${spec.unit === "%" ? "%" : ` ${spec.unit}`}`,
        numericAnswer: total,
        answerType: "numeric",
        derivation: `${a.label} (${a.value}) + ${b.label} (${b.value}) = ${total} ${spec.unit}`,
        skillTags: ["value_reading", "arithmetic"],
        primarySkill: "arithmetic",
      };
    }

    case "difference_two": {
      const idxA = 0;
      const idxB = data.length - 1;
      const a = data[idxA];
      const b = data[idxB];
      const absDiff = Math.abs(a.value - b.value);
      return {
        question: `What is the absolute difference between ${a.label} and ${b.label}?`,
        templateId,
        templateParams: { indexA: idxA, indexB: idxB },
        referenceAnswer: `${absDiff}${spec.unit === "%" ? "%" : ` ${spec.unit}`}`,
        numericAnswer: absDiff,
        answerType: "numeric",
        derivation: `|${a.label} (${a.value}) - ${b.label} (${b.value})| = ${absDiff} ${spec.unit}`,
        skillTags: ["value_reading", "arithmetic"],
        primarySkill: "arithmetic",
      };
    }

    case "trend_direction_delta": {
      const first = data[0];
      const last = data[data.length - 1];
      const delta = last.value - first.value;
      const dir = delta > 0 ? "Increasing" : delta < 0 ? "Decreasing" : "Flat";
      const signed = delta > 0 ? `+${delta}` : `${delta}`;
      return {
        question: `What is the net trend from ${first.label} to ${last.label} (direction and net change)?`,
        templateId,
        templateParams: { startIndex: 0, endIndex: data.length - 1 },
        referenceAnswer: `${dir} (${signed} ${spec.unit})`,
        numericAnswer: delta,
        answerType: "composite",
        derivation: `${last.label} (${last.value}) - ${first.label} (${first.value}) = ${signed} ${spec.unit} (${dir})`,
        skillTags: ["trend", "arithmetic"],
        primarySkill: "trend",
      };
    }

    case "count_above_threshold": {
      const thresh = spec.distractors.thresholdLine?.value ?? 50;
      const matching = data.filter((d) => d.value > thresh);
      return {
        question: `How many categories strictly exceed the ${thresh}${spec.unit === "%" ? "%" : ` ${spec.unit}`} dashed benchmark line?`,
        templateId,
        templateParams: { threshold: thresh },
        referenceAnswer: `${matching.length}`,
        numericAnswer: matching.length,
        answerType: "numeric",
        derivation: `Count(val > ${thresh}): [${matching.map((m) => `${m.label}:${m.value}`).join(", ")}] = ${matching.length}`,
        skillTags: ["counting", "distractor_handling"],
        primarySkill: "counting",
      };
    }

    case "occlusion_value": {
      const targetIdx = spec.distractors.calloutTargetIndex ?? 0;
      const item = data[targetIdx];
      return {
        question: `Accounting for the chart audit callout and grid clutter, what is the value of ${item.label}?`,
        templateId,
        templateParams: { targetIndex: targetIdx },
        referenceAnswer: `${item.value} ${spec.unit}`,
        numericAnswer: item.value,
        answerType: "numeric",
        derivation: `Verified unoccluded value for ${item.label} = ${item.value} ${spec.unit}`,
        skillTags: ["occlusion", "value_reading"],
        primarySkill: "occlusion",
      };
    }

    case "distractor_primary_max": {
      const top = sortedDesc[0];
      return {
        question: `Ignoring the "${spec.distractors.decoySeries?.name ?? "baseline"}" decoy series and dashed target line, which category leads ${spec.seriesName}?`,
        templateId,
        templateParams: { topLabel: top.label },
        referenceAnswer: `${top.label} (${top.value} ${spec.unit})`,
        numericAnswer: top.value,
        answerType: "composite",
        derivation: `Primary series max(${spec.seriesName}) = ${top.label} at ${top.value} ${spec.unit}`,
        skillTags: ["distractor_handling", "comparison"],
        primarySkill: "distractor_handling",
      };
    }

    case "pie_largest_share": {
      const top = sortedDesc[0];
      return {
        question: `Which segment represents the largest share in "${spec.title}", and what is its percentage?`,
        templateId,
        templateParams: { topLabel: top.label },
        referenceAnswer: `${top.label} (${top.value}%)`,
        numericAnswer: top.value,
        answerType: "composite",
        derivation: `Largest slice = ${top.label} at ${top.value}% of 100% total`,
        skillTags: ["comparison", "value_reading"],
        primarySkill: "comparison",
      };
    }

    case "scatter_max_y": {
      const top = sortedDesc[0];
      return {
        question: `Which labeled point achieves the highest ${spec.yAxisLabel} in "${spec.title}"?`,
        templateId,
        templateParams: { topLabel: top.label },
        referenceAnswer: `${top.label} (${top.value} ${spec.unit})`,
        numericAnswer: top.value,
        answerType: "composite",
        derivation: `Highest y-coordinate point = ${top.label} at ${top.value} ${spec.unit}`,
        skillTags: ["comparison", "value_reading"],
        primarySkill: "comparison",
      };
    }
  }
}
