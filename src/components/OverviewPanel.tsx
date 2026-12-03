import React from "react";
import { CheckCircle2, Play, ShieldCheck, Layers, ArrowRight } from "lucide-react";
import {
  BatchGenerationConfig,
  ChartType,
  RejectedCandidate,
  TaskEvaluationResult,
  VisualTask,
} from "../types/factory";

interface OverviewPanelProps {
  tasks: VisualTask[];
  rejected: RejectedCandidate[];
  totalAttempted: number;
  generationMs: number;
  evaluations: TaskEvaluationResult[];
  config: BatchGenerationConfig;
  liveRunning: boolean;
  onConfigChange: (next: BatchGenerationConfig) => void;
  onGenerateBatch: () => void;
  onNavigate: (tab: "tasks" | "leaderboard" | "weakness" | "export" | "readme") => void;
  onSelectTask: (taskId: string) => void;
}

const CHART_TYPE_LABELS: { id: ChartType; label: string }[] = [
  { id: "bar", label: "Bar" },
  { id: "line", label: "Line" },
  { id: "pie", label: "Pie" },
  { id: "scatter", label: "Scatter" },
];

export const OverviewPanel: React.FC<OverviewPanelProps> = ({
  tasks,
  rejected,
  totalAttempted,
  generationMs,
  evaluations,
  config,
  liveRunning,
  onConfigChange,
  onGenerateBatch,
  onNavigate,
  onSelectTask,
}) => {
  const evaluatedModelCount = new Set(evaluations.map((e) => e.modelId)).size;
  const avgGeomErr =
    tasks.length > 0
      ? (
          tasks.reduce((acc, t) => acc + t.geometry.maxGeometryErrorPct, 0) /
          tasks.length
        ).toFixed(3)
      : "0.000";

  const spotlightTasks = tasks.slice(0, 3);

  const toggleChartType = (ct: ChartType) => {
    const exists = config.chartTypes.includes(ct);
    if (exists && config.chartTypes.length === 1) return;
    const nextTypes = exists
      ? config.chartTypes.filter((item) => item !== ct)
      : [...config.chartTypes, ct];
    onConfigChange({ ...config, chartTypes: nextTypes });
  };

  const pipelineStages = [
    {
      step: "01. Spec Generator",
      detail: `${totalAttempted} chart specs sampled across ${config.chartTypes.length} chart types`,
    },
    {
      step: "02. Canvas Renderer",
      detail: `880×540 PNG charts rendered in ${generationMs} ms with varied fonts & clutter`,
    },
    {
      step: "03. Question Templates",
      detail: "7 visual skills: reading, comparison, arithmetic, trend, counting, occlusion, distractors",
    },
    {
      step: "04. Ground Truth",
      detail: "Answers computed directly from raw spec data with zero LLM involvement",
    },
    {
      step: "05. 4-Gate Validation",
      detail: `${tasks.length} verified · ${rejected.length} ambiguous candidates rejected`,
    },
    {
      step: "06. Eval & Auto-Grader",
      detail: `${evaluations.length} model predictions graded with exact + tolerance match`,
    },
  ];

  return (
    <div className="space-y-8">
      {/* Batch Generator Control Banner */}
      <section className="bg-white border border-slate-200 rounded-xl p-6">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6">
          <div className="max-w-2xl space-y-2">
            <p className="text-xs font-semibold tracking-wider text-orange-600 uppercase">
              Automated Synthetic Benchmark
            </p>
            <h2 className="text-2xl font-bold text-slate-900 tracking-tight text-balance">
              Generate verified chart-understanding tasks and expose visual failure modes
            </h2>
            <p className="text-sm text-slate-600 leading-relaxed">
              Every chart is rendered deterministically from a structured spec, paired with an
              independently recomputed answer, and audited against pixel-geometry reconstruction
              before entering evaluation.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={onGenerateBatch}
              disabled={liveRunning}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-orange-600 hover:bg-orange-700 disabled:opacity-50 text-white text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500"
            >
              <Play className="w-4 h-4" />
              Generate New Batch
            </button>
            <button
              type="button"
              onClick={() => onNavigate("leaderboard")}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500"
            >
              Evaluate Models
              <ArrowRight className="w-4 h-4 text-slate-500" />
            </button>
          </div>
        </div>

        {/* Batch Parameters Row */}
        <div className="mt-6 pt-5 border-t border-slate-100 flex flex-wrap items-center gap-6">
          <div className="flex items-center gap-2">
            <span className="text-xs font-medium text-slate-500">Batch Size</span>
            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
              {[25, 50, 75].map((cnt) => (
                <button
                  key={cnt}
                  type="button"
                  onClick={() => onConfigChange({ ...config, count: cnt })}
                  className={`px-3 py-1 text-xs font-medium rounded-md transition-colors tabular-nums cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500 ${
                    config.count === cnt
                      ? "bg-white text-slate-900 shadow-sm"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  {cnt} tasks
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-xs font-medium text-slate-500">Chart Types</span>
            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
              {CHART_TYPE_LABELS.map((ct) => {
                const active = config.chartTypes.includes(ct.id);
                return (
                  <button
                    key={ct.id}
                    type="button"
                    onClick={() => toggleChartType(ct.id)}
                    className={`px-3 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500 ${
                      active
                        ? "bg-white text-orange-700 shadow-sm"
                        : "text-slate-500 hover:text-slate-800"
                    }`}
                  >
                    {ct.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex items-center gap-2">
            <label htmlFor="difficulty-mix-select" className="text-xs font-medium text-slate-500">
              Difficulty Mix
            </label>
            <select
              id="difficulty-mix-select"
              value={config.difficultyMix}
              onChange={(e) =>
                onConfigChange({
                  ...config,
                  difficultyMix: e.target.value as BatchGenerationConfig["difficultyMix"],
                })
              }
              className="px-3 py-1.5 text-xs font-medium bg-white border border-slate-200 rounded-lg text-slate-800 focus:outline-none focus:ring-2 focus:ring-orange-500/20"
            >
              <option value="balanced">Balanced (34 / 34 / 32)</option>
              <option value="hard_heavy">Hard-Heavy Stress Test</option>
              <option value="easy_heavy">Easy-Heavy Baseline</option>
            </select>
          </div>
        </div>
      </section>

      {/* 4-Column KPI Strip */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Verified Tasks</p>
          <p className="mt-2 text-3xl font-bold text-slate-900 tabular-nums">{tasks.length}</p>
          <p className="mt-1 text-xs text-slate-500">
            {Array.from(new Set(tasks.map((t) => t.spec.chartType))).join(" · ")}
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Ambiguous Rejected</p>
          <p className="mt-2 text-3xl font-bold text-slate-900 tabular-nums">{rejected.length}</p>
          <p className="mt-1 text-xs text-slate-500">
            Filtered from {totalAttempted} candidates
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Pixel-to-Spec Error</p>
          <p className="mt-2 text-3xl font-bold text-emerald-700 tabular-nums">{avgGeomErr}%</p>
          <p className="mt-1 text-xs text-slate-500">
            Geometry reverse-parse check
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Models Benchmarked</p>
          <p className="mt-2 text-3xl font-bold text-slate-900 tabular-nums">
            {evaluatedModelCount}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {evaluations.length} total graded predictions
          </p>
        </div>
      </section>

      {/* Pipeline Stages Architecture */}
      <section className="bg-white border border-slate-200 rounded-xl p-6">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <Layers className="w-4 h-4 text-orange-600" />
            <h3 className="text-base font-semibold text-slate-900">
              End-to-End Automated Pipeline
            </h3>
          </div>
          <button
            type="button"
            onClick={() => onNavigate("export")}
            className="text-xs font-medium text-orange-600 hover:text-orange-700 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500 rounded"
          >
            Inspect validation log →
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {pipelineStages.map((stage) => (
            <div
              key={stage.step}
              className="p-4 rounded-lg bg-slate-50 border border-slate-200/80"
            >
              <div className="text-sm font-semibold text-slate-900">{stage.step}</div>
              <p className="mt-1 text-xs text-slate-600 leading-relaxed">{stage.detail}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Featured Challenge Cards */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-base font-semibold text-slate-900">
              Sample Generated & Verified Tasks
            </h3>
            <p className="text-xs text-slate-500">
              Each reference answer is computed deterministically from the spec and cross-checked
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate("tasks")}
            className="text-xs font-semibold text-orange-600 hover:text-orange-700 cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500 rounded"
          >
            Browse all {tasks.length} tasks →
          </button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          {spotlightTasks.map((task) => (
            <button
              key={task.id}
              type="button"
              onClick={() => {
                onSelectTask(task.id);
                onNavigate("tasks");
              }}
              className="text-left bg-white border border-slate-200 hover:border-orange-300 rounded-xl overflow-hidden transition-colors cursor-pointer flex flex-col focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500"
            >
              <div className="bg-slate-50 border-b border-slate-200 p-3 w-full">
                <img
                  src={task.imageDataUrl}
                  alt={task.spec.title}
                  className="w-full h-44 object-contain bg-white rounded-lg border border-slate-200/70"
                />
              </div>

              <div className="p-5 flex-1 flex flex-col justify-between space-y-4 w-full">
                <div>
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <span className="text-[11px] font-bold tracking-wider text-orange-600 uppercase">
                      QUESTION
                    </span>
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-[11px] font-semibold">
                      <CheckCircle2 className="w-3 h-3" />
                      VERIFIED
                    </span>
                  </div>
                  <p className="text-sm font-medium text-slate-900 leading-snug">
                    {task.question}
                  </p>
                </div>

                <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-3">
                  <div>
                    <div className="text-[11px] font-medium text-slate-500">
                      Reference Answer
                    </div>
                    <div className="text-sm font-bold text-slate-900 tabular-nums">
                      {task.referenceAnswer}
                    </div>
                  </div>
                  <div className="text-right text-xs text-slate-500">
                    <span>{task.spec.chartType}</span>
                    <span aria-hidden="true"> · </span>
                    <span>{task.difficulty}</span>
                  </div>
                </div>
              </div>
            </button>
          ))}
        </div>
      </section>

      {/* Why Errors Matter Callout */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <ShieldCheck className="w-5 h-5 text-orange-600 mt-0.5 shrink-0" />
          <div>
            <h4 className="text-sm font-semibold text-slate-900">
              Independent Ground Truth — Zero Model Circularity
            </h4>
            <p className="text-xs text-slate-600 mt-0.5 max-w-3xl leading-relaxed">
              Misreading a single bar by 10% in an earnings release or clinical report distorts
              automated summaries. Visual Task Factory isolates visual parsing from language priors
              by computing every answer from structured spec JSON and validating rendered pixel
              geometries independently.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => onNavigate("readme")}
          className="px-3.5 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500"
        >
          Read Methodology
        </button>
      </section>
    </div>
  );
};
