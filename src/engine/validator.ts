import {
  ChartSpec,
  QuestionTemplateId,
  VerificationChecks,
} from "../types/factory";
import { RenderedGeometry } from "../types/factory";
import { GeneratedQuestion } from "./questionGenerator";

/**
 * Independent deterministic recomputer: verifies answer straight from raw ChartSpec
 * without relying on questionGenerator's internal variables.
 */
function independentRecompute(
  spec: ChartSpec,
  templateId: QuestionTemplateId,
  params: Record<string, string | number>
): string {
  const rows = spec.data;
  const suffix = spec.unit === "%" ? "%" : ` ${spec.unit}`;

  switch (templateId) {
    case "exact_value": {
      const found = rows.find((r) => r.label === params.targetLabel);
      return found ? `${found.value}${suffix}` : "INVALID";
    }
    case "tallest_and_margin": {
      const ordered = [...rows].sort((a, b) => b.value - a.value);
      return `${ordered[0].label} by ${ordered[0].value - ordered[1].value}${suffix}`;
    }
    case "lowest_category": {
      const ordered = [...rows].sort((a, b) => a.value - b.value);
      return ordered[0].label;
    }
    case "sum_two": {
      const a = rows[Number(params.indexA)];
      const b = rows[Number(params.indexB)];
      return `${a.value + b.value}${suffix}`;
    }
    case "difference_two": {
      const a = rows[Number(params.indexA)];
      const b = rows[Number(params.indexB)];
      return `${Math.abs(a.value - b.value)}${suffix}`;
    }
    case "trend_direction_delta": {
      const s = rows[Number(params.startIndex)];
      const e = rows[Number(params.endIndex)];
      const d = e.value - s.value;
      const dir = d > 0 ? "Increasing" : d < 0 ? "Decreasing" : "Flat";
      return `${dir} (${d > 0 ? `+${d}` : d} ${spec.unit})`;
    }
    case "count_above_threshold": {
      const thresh = Number(params.threshold);
      return `${rows.filter((r) => r.value > thresh).length}`;
    }
    case "occlusion_value": {
      const target = rows[Number(params.targetIndex)];
      return `${target.value} ${spec.unit}`;
    }
    case "distractor_primary_max":
    case "scatter_max_y": {
      const ordered = [...rows].sort((a, b) => b.value - a.value);
      return `${ordered[0].label} (${ordered[0].value} ${spec.unit})`;
    }
    case "pie_largest_share": {
      const ordered = [...rows].sort((a, b) => b.value - a.value);
      return `${ordered[0].label} (${ordered[0].value}%)`;
    }
  }
}

export function validateTaskCandidate(
  spec: ChartSpec,
  q: GeneratedQuestion,
  geometry: RenderedGeometry
): { passed: boolean; checks: VerificationChecks; failedGate?: "sufficiency" | "recomputation" | "geometry" | "ambiguity" } {
  // 1. Sufficiency Check: answer must be derivable from visible evidence only
  let sufficiencyPassed = true;
  let sufficiencyNote = "Visible data labels and axis grid provide unambiguous numeric evidence.";

  if (spec.chartType === "pie" && !spec.showDataLabels) {
    sufficiencyPassed = false;
    sufficiencyNote = "Rejected: Pie chart omits slice percentages, making numeric reading ambiguous.";
  } else if (
    !spec.showDataLabels &&
    (q.primarySkill === "value_reading" || q.primarySkill === "arithmetic")
  ) {
    // Check if values sit cleanly on y-axis ticks or half-ticks
    const halfStep = spec.yStep / 2;
    const allAligned = spec.data.every((d) => d.value % halfStep === 0);
    if (!allAligned) {
      sufficiencyPassed = false;
      sufficiencyNote = `Rejected: Data labels hidden and values do not align to ${halfStep}-unit gridlines.`;
    } else {
      sufficiencyNote = `Values align cleanly with ${spec.yStep}-unit axis gridlines.`;
    }
  }

  // 2. Independent Deterministic Recomputation
  const recomputed = independentRecompute(spec, q.templateId, q.templateParams);
  const recomputationPassed = recomputed === q.referenceAnswer;

  // 3. Geometry / Chart-Parsing Cross-Check
  const geometryCheckPassed =
    geometry.maxGeometryErrorPct < 1.0 &&
    geometry.labelOverlapCount === 0 &&
    geometry.outOfBoundsCount === 0;

  // 4. Ambiguity Rejection (near-ties or threshold boundary ties)
  let ambiguityPassed = true;
  let rejectionReason: string | undefined;

  if (!sufficiencyPassed) {
    rejectionReason = sufficiencyNote;
    return {
      passed: false,
      failedGate: "sufficiency",
      checks: {
        sufficiencyPassed,
        sufficiencyNote,
        recomputationPassed,
        recomputationValue: recomputed,
        geometryCheckPassed,
        maxGeometryErrorPct: geometry.maxGeometryErrorPct,
        ambiguityPassed,
        rejectionReason,
      },
    };
  }

  if (!recomputationPassed) {
    rejectionReason = `Recomputation mismatch: expected "${q.referenceAnswer}", got "${recomputed}".`;
    return {
      passed: false,
      failedGate: "recomputation",
      checks: {
        sufficiencyPassed,
        sufficiencyNote,
        recomputationPassed,
        recomputationValue: recomputed,
        geometryCheckPassed,
        maxGeometryErrorPct: geometry.maxGeometryErrorPct,
        ambiguityPassed,
        rejectionReason,
      },
    };
  }

  if (!geometryCheckPassed) {
    rejectionReason = `Geometry audit failed: ${geometry.labelOverlapCount} label overlaps, ${geometry.outOfBoundsCount} clipped boxes, ${geometry.maxGeometryErrorPct}% pixel error.`;
    return {
      passed: false,
      failedGate: "geometry",
      checks: {
        sufficiencyPassed,
        sufficiencyNote,
        recomputationPassed,
        recomputationValue: recomputed,
        geometryCheckPassed,
        maxGeometryErrorPct: geometry.maxGeometryErrorPct,
        ambiguityPassed,
        rejectionReason,
      },
    };
  }

  // Near-tie rejection on comparison tasks
  const desc = [...spec.data].sort((a, b) => b.value - a.value);
  const asc = [...spec.data].sort((a, b) => a.value - b.value);

  if (
    (q.templateId === "tallest_and_margin" ||
      q.templateId === "pie_largest_share" ||
      q.templateId === "distractor_primary_max" ||
      q.templateId === "scatter_max_y") &&
    desc.length >= 2 &&
    desc[0].value - desc[1].value < 3
  ) {
    ambiguityPassed = false;
    rejectionReason = `Ambiguity gate: Near-tie between top two categories (${desc[0].label}=${desc[0].value} vs ${desc[1].label}=${desc[1].value}).`;
  } else if (
    q.templateId === "lowest_category" &&
    asc.length >= 2 &&
    asc[1].value - asc[0].value < 3
  ) {
    ambiguityPassed = false;
    rejectionReason = `Ambiguity gate: Near-tie at minimum (${asc[0].label}=${asc[0].value} vs ${asc[1].label}=${asc[1].value}).`;
  } else if (q.templateId === "count_above_threshold" && spec.distractors.thresholdLine) {
    const tVal = spec.distractors.thresholdLine.value;
    const onLine = spec.data.find((d) => Math.abs(d.value - tVal) <= 1);
    if (onLine) {
      ambiguityPassed = false;
      rejectionReason = `Ambiguity gate: "${onLine.label}" (${onLine.value}) sits too close to threshold line (${tVal}).`;
    }
  }

  const passed =
    sufficiencyPassed &&
    recomputationPassed &&
    geometryCheckPassed &&
    ambiguityPassed;

  return {
    passed,
    failedGate: passed ? undefined : "ambiguity",
    checks: {
      sufficiencyPassed,
      sufficiencyNote,
      recomputationPassed,
      recomputationValue: recomputed,
      geometryCheckPassed,
      maxGeometryErrorPct: geometry.maxGeometryErrorPct,
      ambiguityPassed,
      rejectionReason,
    },
  };
}
