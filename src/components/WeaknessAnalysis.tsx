import React, { useMemo, useState } from "react";
import { CheckCircle2, XCircle, AlertTriangle } from "lucide-react";
import {
  ClutterLevel,
  FailureMode,
  SkillTag,
  TaskEvaluationResult,
  VisualTask,
} from "../types/factory";
import { AVAILABLE_MODELS } from "../engine/evaluator";

interface WeaknessAnalysisProps {
  tasks: VisualTask[];
  evaluations: TaskEvaluationResult[];
  onInspectTask: (taskId: string) => void;
}

const SKILLS: { id: SkillTag; label: string }[] = [
  { id: "value_reading", label: "Value Reading" },
  { id: "comparison", label: "Comparison" },
  { id: "arithmetic", label: "Arithmetic" },
  { id: "trend", label: "Trend" },
  { id: "counting", label: "Counting" },
  { id: "occlusion", label: "Occlusion" },
  { id: "distractor_handling", label: "Distractor Handling" },
];

const FAILURE_LABELS: Record<FailureMode, string> = {
  tallest_bar_error: "Tallest-Bar / Max Error",
  difference_arithmetic: "Difference Arithmetic",
  dual_axis_confusion: "Dual-Axis / Decoy Confusion",
  distractor_misread: "Distractor / Threshold Misread",
  legend_swap: "Legend Swap",
  axis_scale_misread: "Axis Scale Misread",
  trend_reversal: "Trend Reversal",
  occlusion_miss: "Occlusion / Callout Miss",
  none: "None",
};

function heatCellStyle(pct: number | null): string {
  if (pct === null) return "bg-slate-50 text-slate-400 border-slate-200";
  if (pct >= 90) return "bg-emerald-50 text-emerald-800 border-emerald-200";
  if (pct >= 75) return "bg-amber-50 text-amber-800 border-amber-200";
  return "bg-red-50 text-red-800 border-red-200";
}

export const WeaknessAnalysis: React.FC<WeaknessAnalysisProps> = ({
  tasks,
  evaluations,
  onInspectTask,
}) => {
  const [heatmapMode, setHeatmapMode] = useState<"model_skill" | "clutter_skill">(
    "model_skill"
  );
  const [selectedModelFilter, setSelectedModelFilter] = useState<string>("all");

  const taskMap = useMemo(() => new Map(tasks.map((t) => [t.id, t])), [tasks]);

  const clutterLevels: ClutterLevel[] = ["low", "medium", "high"];

  const failureCounts = useMemo(() => {
    const counts = new Map<FailureMode, number>();
    for (const ev of evaluations) {
      if (!ev.toleranceMatch && ev.failureMode !== "none") {
        counts.set(ev.failureMode, (counts.get(ev.failureMode) ?? 0) + 1);
      }
    }
    return Array.from(counts.entries()).sort((a, b) => b[1] - a[1]);
  }, [evaluations]);

  const errorExamples = useMemo(() => {
    return evaluations
      .filter(
        (ev) =>
          !ev.toleranceMatch &&
          (selectedModelFilter === "all" || ev.modelId === selectedModelFilter)
      )
      .slice(0, 12);
  }, [evaluations, selectedModelFilter]);

  return (
    <div className="space-y-6">
      {/* Weakness Heatmap */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-bold text-slate-900">Weakness Heatmap</h2>
            <p className="text-xs text-slate-600 mt-0.5">
              Accuracy breakdown highlighting where models degrade across reasoning skills and
              visual clutter
            </p>
          </div>

          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            <button
              type="button"
              onClick={() => setHeatmapMode("model_skill")}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500 ${
                heatmapMode === "model_skill"
                  ? "bg-white text-slate-900 shadow-sm"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              Model × Skill
            </button>
            <button
              type="button"
              onClick={() => setHeatmapMode("clutter_skill")}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500 ${
                heatmapMode === "clutter_skill"
                  ? "bg-white text-slate-900 shadow-sm"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              Clutter × Skill
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          {heatmapMode === "model_skill" ? (
            <table className="w-full border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-600">
                  <th className="py-2.5 pr-4 text-left font-semibold">Skill</th>
                  {AVAILABLE_MODELS.map((m) => (
                    <th key={m.id} className="py-2.5 px-2 text-center font-semibold">
                      {m.name}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {SKILLS.map((skill) => {
                  const skillTaskIds = new Set(
                    tasks
                      .filter((t) => t.skillTags.includes(skill.id))
                      .map((t) => t.id)
                  );
                  return (
                    <tr key={skill.id}>
                      <td className="py-2.5 pr-4 font-medium text-slate-800 whitespace-nowrap">
                        {skill.label}{" "}
                        <span className="text-slate-400 font-mono tabular-nums">
                          ({skillTaskIds.size})
                        </span>
                      </td>
                      {AVAILABLE_MODELS.map((m) => {
                        const rows = evaluations.filter(
                          (e) => e.modelId === m.id && skillTaskIds.has(e.taskId)
                        );
                        const pct =
                          rows.length > 0
                            ? (rows.filter((r) => r.toleranceMatch).length /
                                rows.length) *
                              100
                            : null;
                        return (
                          <td key={m.id} className="p-1.5 text-center">
                            <div
                              className={`py-2 px-3 rounded-lg border font-mono font-semibold tabular-nums ${heatCellStyle(
                                pct
                              )}`}
                            >
                              {pct === null ? "—" : `${pct.toFixed(0)}%`}
                            </div>
                          </td>
                        );
                      })}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          ) : (
            <table className="w-full border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-600">
                  <th className="py-2.5 pr-4 text-left font-semibold">Skill</th>
                  {clutterLevels.map((cl) => (
                    <th key={cl} className="py-2.5 px-2 text-center font-semibold capitalize">
                      {cl} Clutter
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {SKILLS.map((skill) => (
                  <tr key={skill.id}>
                    <td className="py-2.5 pr-4 font-medium text-slate-800 whitespace-nowrap">
                      {skill.label}
                    </td>
                    {clutterLevels.map((cl) => {
                      const matchingIds = new Set(
                        tasks
                          .filter(
                            (t) =>
                              t.skillTags.includes(skill.id) &&
                              t.clutterLevel === cl
                          )
                          .map((t) => t.id)
                      );
                      const rows = evaluations.filter((e) =>
                        matchingIds.has(e.taskId)
                      );
                      const pct =
                        rows.length > 0
                          ? (rows.filter((r) => r.toleranceMatch).length /
                              rows.length) *
                            100
                          : null;
                      return (
                        <td key={cl} className="p-1.5 text-center">
                          <div
                            className={`py-2 px-3 rounded-lg border font-mono font-semibold tabular-nums ${heatCellStyle(
                              pct
                            )}`}
                          >
                            {pct === null ? "—" : `${pct.toFixed(0)}%`}
                          </div>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </section>

      {/* Failure Mode Taxonomy */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <div className="flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 text-orange-600" />
          <h3 className="text-base font-semibold text-slate-900">
            Surfaced Failure Modes
          </h3>
        </div>

        {failureCounts.length === 0 ? (
          <p className="text-xs text-slate-500">
            No evaluation errors recorded for the active batch.
          </p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {failureCounts.map(([mode, count]) => (
              <div
                key={mode}
                className="p-4 rounded-lg bg-slate-50 border border-slate-200"
              >
                <div className="text-xs font-semibold text-slate-800">
                  {FAILURE_LABELS[mode]}
                </div>
                <div className="mt-1 text-2xl font-bold text-red-700 tabular-nums">
                  {count}
                </div>
                <div className="text-[11px] text-slate-500">failed predictions</div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Error Examples Gallery */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-semibold text-slate-900">Error Examples</h3>
            <p className="text-xs text-slate-500">
              Concrete visual misunderstandings comparing model outputs to verified reference answers
            </p>
          </div>

          <select
            aria-label="Filter error examples by model"
            value={selectedModelFilter}
            onChange={(e) => setSelectedModelFilter(e.target.value)}
            className="px-3 py-1.5 text-xs font-medium bg-white border border-slate-200 rounded-lg text-slate-700"
          >
            <option value="all">All Models</option>
            {AVAILABLE_MODELS.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
          </select>
        </div>

        {errorExamples.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-xl p-8 text-center text-xs text-slate-500">
            No error examples found for this filter.
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {errorExamples.map((ev, idx) => {
              const task = taskMap.get(ev.taskId);
              if (!task) return null;
              const modelName =
                AVAILABLE_MODELS.find((m) => m.id === ev.modelId)?.name ?? ev.modelId;

              return (
                <button
                  key={`${ev.taskId}-${ev.modelId}-${idx}`}
                  type="button"
                  onClick={() => onInspectTask(task.id)}
                  className="text-left bg-white border border-slate-200 hover:border-orange-300 rounded-xl overflow-hidden cursor-pointer transition-colors flex flex-col focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500"
                >
                  <div className="bg-slate-50 border-b border-slate-200 p-3 w-full">
                    <img
                      src={task.imageDataUrl}
                      alt={task.spec.title}
                      className="w-full h-44 object-contain bg-white rounded-lg border border-slate-200/70"
                    />
                  </div>
                  <div className="p-5 space-y-3 w-full">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-bold tracking-wider text-orange-600 uppercase">
                        QUESTION
                      </span>
                      <span className="text-xs font-medium text-red-700">
                        {FAILURE_LABELS[ev.failureMode]}
                      </span>
                    </div>

                    <p className="text-sm font-medium text-slate-900">{task.question}</p>

                    <div className="grid grid-cols-2 gap-3 pt-2 border-t border-slate-100 text-xs">
                      <div className="p-2.5 rounded-lg bg-emerald-50/70 border border-emerald-200">
                        <div className="flex items-center gap-1 font-semibold text-emerald-700">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          VERIFIED
                        </div>
                        <div className="mt-1 font-mono font-bold text-emerald-900 tabular-nums">
                          {task.referenceAnswer}
                        </div>
                      </div>

                      <div className="p-2.5 rounded-lg bg-red-50/70 border border-red-200">
                        <div className="flex items-center gap-1 font-semibold text-red-700 truncate">
                          <XCircle className="w-3.5 h-3.5 shrink-0" />
                          <span className="truncate">{modelName}</span>
                        </div>
                        <div className="mt-1 font-mono font-bold text-red-900 tabular-nums">
                          {ev.predictedAnswer}
                        </div>
                      </div>
                    </div>

                    <div className="text-[11px] text-slate-500 flex items-center justify-between">
                      <span>
                        {task.id} · {task.spec.chartType} · clutter: {task.clutterLevel}
                      </span>
                      {ev.numericErrorPct !== null && (
                        <span className="font-mono text-red-600 tabular-nums">
                          Δ {ev.numericErrorPct}%
                        </span>
                      )}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};
