export type ChartType = "bar" | "line" | "pie" | "scatter";

export type SkillTag =
  | "value_reading"
  | "comparison"
  | "arithmetic"
  | "trend"
  | "counting"
  | "occlusion"
  | "distractor_handling";

export type Difficulty = "easy" | "medium" | "hard";

export type ClutterLevel = "low" | "medium" | "high";

export type VerificationStatus =
  | "verified"
  | "rejected"
  | "human_approved"
  | "human_flagged";

export type ChartStylePreset =
  | "editorial_report"
  | "matplotlib_classic"
  | "plotly_modern"
  | "scientific_journal";

export type FailureMode =
  | "tallest_bar_error"
  | "difference_arithmetic"
  | "dual_axis_confusion"
  | "distractor_misread"
  | "legend_swap"
  | "axis_scale_misread"
  | "trend_reversal"
  | "occlusion_miss"
  | "none";

export interface DataPoint {
  label: string;
  value: number;
  xValue?: number; // used for scatter
}

export interface ChartDistractors {
  thresholdLine?: {
    label: string;
    value: number;
    color: string;
  };
  decoySeries?: {
    name: string;
    values: number[];
    color: string;
  };
  watermarkText?: string;
  calloutText?: string;
  calloutTargetIndex?: number;
  dualAxisDecoy?: boolean;
}

export interface ChartSpec {
  seed: number;
  domain: string;
  chartType: ChartType;
  title: string;
  subtitle?: string;
  xAxisLabel: string;
  yAxisLabel: string;
  unit: string;
  seriesName: string;
  data: DataPoint[];
  colors: string[];
  stylePreset: ChartStylePreset;
  fontFamily: string;
  gridStyle: "horizontal" | "both" | "none";
  legendPosition: "top" | "inside_right" | "bottom" | "none";
  showDataLabels: boolean;
  rotateXLabels: boolean;
  yMin: number;
  yMax: number;
  yStep: number;
  difficulty: Difficulty;
  clutterLevel: ClutterLevel;
  distractors: ChartDistractors;
}

export interface LabelBoundingBox {
  label: string;
  kind: "title" | "axis_label" | "data_label" | "legend" | "annotation";
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface ParsedGeometryPrimitive {
  label: string;
  expectedValue: number;
  reconstructedValue: number;
  errorPct: number;
}

export interface RenderedGeometry {
  width: number;
  height: number;
  boundingBoxes: LabelBoundingBox[];
  parsedPrimitives: ParsedGeometryPrimitive[];
  maxGeometryErrorPct: number;
  labelOverlapCount: number;
  outOfBoundsCount: number;
}

export interface VerificationChecks {
  sufficiencyPassed: boolean;
  sufficiencyNote: string;
  recomputationPassed: boolean;
  recomputationValue: string;
  geometryCheckPassed: boolean;
  maxGeometryErrorPct: number;
  ambiguityPassed: boolean;
  rejectionReason?: string;
}

export type QuestionTemplateId =
  | "exact_value"
  | "tallest_and_margin"
  | "lowest_category"
  | "sum_two"
  | "difference_two"
  | "trend_direction_delta"
  | "count_above_threshold"
  | "occlusion_value"
  | "distractor_primary_max"
  | "pie_largest_share"
  | "scatter_max_y";

export interface VisualTask {
  id: string;
  imagePath: string;
  imageDataUrl: string;
  question: string;
  templateId: QuestionTemplateId;
  templateParams: Record<string, string | number>;
  referenceAnswer: string;
  numericAnswer: number | null;
  answerType: "numeric" | "categorical" | "composite";
  derivation: string;
  skillTags: SkillTag[];
  primarySkill: SkillTag;
  difficulty: Difficulty;
  clutterLevel: ClutterLevel;
  spec: ChartSpec;
  geometry: RenderedGeometry;
  verificationStatus: VerificationStatus;
  verificationChecks: VerificationChecks;
  humanReviewNote?: string;
}

export interface RejectedCandidate {
  id: string;
  chartType: ChartType;
  title: string;
  question: string;
  primarySkill: SkillTag;
  difficulty: Difficulty;
  clutterLevel: ClutterLevel;
  reason: string;
  failedGate: "sufficiency" | "recomputation" | "geometry" | "ambiguity";
}

export interface ModelDefinition {
  id: string;
  name: string;
  provider: string;
  mode: "live_api" | "benchmark_baseline";
  description: string;
}

export interface TaskEvaluationResult {
  taskId: string;
  modelId: string;
  predictedAnswer: string;
  reasoning?: string;
  exactMatch: boolean;
  toleranceMatch: boolean;
  numericErrorPct: number | null;
  failureMode: FailureMode;
  latencyMs: number;
  evaluatedAt: string;
  isLiveApi: boolean;
}

export interface BatchGenerationConfig {
  count: number;
  chartTypes: ChartType[];
  difficultyMix: "balanced" | "hard_heavy" | "easy_heavy";
  seedOffset: number;
}
