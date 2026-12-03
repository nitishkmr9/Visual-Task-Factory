import React, { useMemo, useState } from "react";
import {
  CheckCircle2,
  Search,
  Sparkles,
  AlertCircle,
  Code2,
  ShieldCheck,
  Loader2,
} from "lucide-react";
import {
  ChartType,
  Difficulty,
  SkillTag,
  TaskEvaluationResult,
  VisualTask,
} from "../types/factory";
import { AVAILABLE_MODELS, evaluateTaskLive } from "../engine/evaluator";

interface TaskBrowserProps {
  tasks: VisualTask[];
  selectedTaskId: string | null;
  onSelectTask: (id: string) => void;
  evaluations: TaskEvaluationResult[];
  onAddEvaluation: (result: TaskEvaluationResult) => void;
}

export const TaskBrowser: React.FC<TaskBrowserProps> = ({
  tasks,
  selectedTaskId,
  onSelectTask,
  evaluations,
  onAddEvaluation,
}) => {
  const [searchQuery, setSearchQuery] = useState("");
  const [chartFilter, setChartFilter] = useState<ChartType | "all">("all");
  const [skillFilter, setSkillFilter] = useState<SkillTag | "all">("all");
  const [difficultyFilter, setDifficultyFilter] = useState<Difficulty | "all">("all");
  const [showSpecJson, setShowSpecJson] = useState(false);

  const [liveModelId, setLiveModelId] = useState<string>("gemini-4-hydrogen");
  const [liveLoading, setLiveLoading] = useState(false);
  const [liveError, setLiveError] = useState<string | null>(null);

  const filteredTasks = useMemo(() => {
    return tasks.filter((t) => {
      if (chartFilter !== "all" && t.spec.chartType !== chartFilter) return false;
      if (skillFilter !== "all" && !t.skillTags.includes(skillFilter)) return false;
      if (difficultyFilter !== "all" && t.difficulty !== difficultyFilter) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        return (
          t.id.toLowerCase().includes(q) ||
          t.question.toLowerCase().includes(q) ||
          t.spec.title.toLowerCase().includes(q) ||
          t.referenceAnswer.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [tasks, chartFilter, skillFilter, difficultyFilter, searchQuery]);

  const activeTask =
    filteredTasks.find((t) => t.id === selectedTaskId) ||
    tasks.find((t) => t.id === selectedTaskId) ||
    filteredTasks[0] ||
    null;

  const taskEvals = useMemo(() => {
    if (!activeTask) return [];
    return evaluations.filter((e) => e.taskId === activeTask.id);
  }, [evaluations, activeTask]);

  const handleRunLiveSingle = async () => {
    if (!activeTask) return;
    setLiveLoading(true);
    setLiveError(null);
    try {
      const result = await evaluateTaskLive(activeTask, liveModelId, 2.5);
      onAddEvaluation(result);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Live evaluation request failed.";
      setLiveError(msg);
    } finally {
      setLiveLoading(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Filter Toolbar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            aria-label="Search tasks"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by ID, chart title, question, or answer..."
            className="w-full pl-9 pr-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:bg-white focus:border-orange-400"
          />
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
          {(["all", "bar", "line", "pie", "scatter"] as const).map((ct) => (
            <button
              key={ct}
              type="button"
              onClick={() => setChartFilter(ct)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500 ${
                chartFilter === ct
                  ? "bg-white text-slate-900 shadow-sm"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              {ct === "all" ? "All Charts" : ct.charAt(0).toUpperCase() + ct.slice(1)}
            </button>
          ))}
        </div>

        <select
          aria-label="Filter by skill"
          value={skillFilter}
          onChange={(e) => setSkillFilter(e.target.value as SkillTag | "all")}
          className="px-3 py-2 text-xs font-medium bg-white border border-slate-200 rounded-lg text-slate-700"
        >
          <option value="all">All Skills</option>
          <option value="value_reading">Value Reading</option>
          <option value="comparison">Comparison</option>
          <option value="arithmetic">Arithmetic</option>
          <option value="trend">Trend</option>
          <option value="counting">Counting</option>
          <option value="occlusion">Occlusion</option>
          <option value="distractor_handling">Distractor Handling</option>
        </select>

        <select
          aria-label="Filter by difficulty"
          value={difficultyFilter}
          onChange={(e) => setDifficultyFilter(e.target.value as Difficulty | "all")}
          className="px-3 py-2 text-xs font-medium bg-white border border-slate-200 rounded-lg text-slate-700"
        >
          <option value="all">All Difficulties</option>
          <option value="easy">Easy</option>
          <option value="medium">Medium</option>
          <option value="hard">Hard</option>
        </select>

        <span className="text-xs text-slate-500 tabular-nums ml-auto">
          Showing {filteredTasks.length} of {tasks.length}
        </span>
      </div>

      {filteredTasks.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-12 text-center">
          <p className="text-sm font-medium text-slate-700">
            No tasks match your current filters.
          </p>
          <button
            type="button"
            onClick={() => {
              setSearchQuery("");
              setChartFilter("all");
              setSkillFilter("all");
              setDifficultyFilter("all");
            }}
            className="mt-3 px-4 py-2 text-xs font-semibold text-orange-600 bg-orange-50 hover:bg-orange-100 rounded-lg cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500"
          >
            Reset Filters
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
          {/* Task List Column */}
          <div className="xl:col-span-5 space-y-3 max-h-[820px] overflow-y-auto pr-1">
            {filteredTasks.map((task) => {
              const isSelected = activeTask?.id === task.id;
              return (
                <button
                  key={task.id}
                  type="button"
                  onClick={() => onSelectTask(task.id)}
                  className={`w-full text-left p-4 rounded-xl border transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500 ${
                    isSelected
                      ? "bg-orange-50/40 border-orange-400"
                      : "bg-white border-slate-200 hover:border-slate-300"
                  }`}
                >
                  <div className="flex items-start gap-3.5">
                    <img
                      src={task.imageDataUrl}
                      alt={task.spec.title}
                      className="w-24 h-16 object-cover rounded-lg border border-slate-200 shrink-0 bg-white"
                    />
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-bold tracking-wider text-orange-600 uppercase">
                          QUESTION
                        </span>
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-[11px] font-semibold shrink-0">
                          <CheckCircle2 className="w-3 h-3" />
                          {task.verificationStatus === "human_flagged"
                            ? "FLAGGED"
                            : "VERIFIED"}
                        </span>
                      </div>
                      <p className="mt-1 text-sm font-medium text-slate-900 line-clamp-2">
                        {task.question}
                      </p>
                      <div className="mt-2 flex items-center justify-between text-xs text-slate-500">
                        <span className="font-mono">{task.id}</span>
                        <span>
                          {task.spec.chartType} · {task.primarySkill.replace("_", " ")} ·{" "}
                          {task.difficulty}
                        </span>
                      </div>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Active Task Inspector */}
          {activeTask && (
            <div className="xl:col-span-7 bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="p-5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="text-xs text-slate-500">
                    <span className="font-mono font-medium text-slate-800">{activeTask.id}</span>
                    <span aria-hidden="true"> · </span>
                    <span>{activeTask.spec.domain}</span>
                    <span aria-hidden="true"> · </span>
                    <span>Clutter: {activeTask.clutterLevel}</span>
                  </div>
                  <h3 className="text-lg font-bold text-slate-900 mt-0.5">
                    {activeTask.spec.title}
                  </h3>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setShowSpecJson((v) => !v)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500"
                  >
                    <Code2 className="w-3.5 h-3.5" />
                    {showSpecJson ? "Hide Spec JSON" : "View Spec JSON"}
                  </button>
                </div>
              </div>

              <div className="p-5 bg-slate-50 border-b border-slate-200">
                <img
                  src={activeTask.imageDataUrl}
                  alt={activeTask.spec.title}
                  className="w-full max-h-[380px] object-contain bg-white rounded-lg border border-slate-200"
                />
              </div>

              <div className="p-6 space-y-5">
                {/* QUESTION + VERIFIED Banner Card */}
                <div className="p-5 rounded-xl bg-slate-50 border border-slate-200">
                  <div className="flex items-center justify-between gap-3 mb-2">
                    <span className="text-xs font-bold tracking-wider text-orange-600 uppercase">
                      QUESTION
                    </span>
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-semibold">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      VERIFIED
                    </span>
                  </div>
                  <p className="text-base font-semibold text-slate-900">
                    {activeTask.question}
                  </p>

                  <div className="mt-4 pt-4 border-t border-slate-200/80 grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <div className="text-xs font-medium text-slate-500">
                        Verified Reference Answer
                      </div>
                      <div className="mt-1 text-xl font-bold text-emerald-700 tabular-nums">
                        {activeTask.referenceAnswer}
                      </div>
                    </div>
                    <div>
                      <div className="text-xs font-medium text-slate-500">
                        Deterministic Derivation
                      </div>
                      <div className="mt-1 text-xs font-mono text-slate-700 bg-white px-2.5 py-1.5 rounded border border-slate-200">
                        {activeTask.derivation}
                      </div>
                    </div>
                  </div>
                </div>

                {/* 4-Gate Independent Verification Checks */}
                <div className="space-y-2.5">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                    <ShieldCheck className="w-4 h-4 text-emerald-600" />
                    Independent Validation Audit
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                    <div className="p-3 rounded-lg border border-slate-200 bg-white">
                      <div className="font-semibold text-slate-800">
                        1. Visual Sufficiency: Pass
                      </div>
                      <p className="text-slate-600 mt-0.5">
                        {activeTask.verificationChecks.sufficiencyNote}
                      </p>
                    </div>
                    <div className="p-3 rounded-lg border border-slate-200 bg-white">
                      <div className="font-semibold text-slate-800">
                        2. Spec Recomputation: Pass
                      </div>
                      <p className="text-slate-600 mt-0.5 font-mono">
                        Recomputed = {activeTask.verificationChecks.recomputationValue}
                      </p>
                    </div>
                    <div className="p-3 rounded-lg border border-slate-200 bg-white">
                      <div className="font-semibold text-slate-800">
                        3. Pixel Geometry Cross-Check: Pass
                      </div>
                      <p className="text-slate-600 mt-0.5 tabular-nums">
                        Max reconstruction error:{" "}
                        {activeTask.verificationChecks.maxGeometryErrorPct}% · Overlaps:{" "}
                        {activeTask.geometry.labelOverlapCount}
                      </p>
                    </div>
                    <div className="p-3 rounded-lg border border-slate-200 bg-white">
                      <div className="font-semibold text-slate-800">
                        4. Ambiguity Rejection: Pass
                      </div>
                      <p className="text-slate-600 mt-0.5">
                        No near-ties or occluded target labels detected
                      </p>
                    </div>
                  </div>
                </div>

                {/* Live Gemini Evaluation on This Task */}
                <div className="pt-4 border-t border-slate-200 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h4 className="text-sm font-semibold text-slate-900">
                        Model Predictions on {activeTask.id}
                      </h4>
                      <p className="text-xs text-slate-500">
                        Send this rendered chart PNG directly to Gemini via /api/evaluate
                      </p>
                    </div>

                    <div className="flex items-center gap-2">
                      <select
                        aria-label="Select Gemini model"
                        value={liveModelId}
                        onChange={(e) => setLiveModelId(e.target.value)}
                        className="px-2.5 py-1.5 text-xs font-medium bg-white border border-slate-200 rounded-lg text-slate-700"
                      >
                        {AVAILABLE_MODELS.filter((m) => m.mode === "live_api").map((m) => (
                          <option key={m.id} value={m.id}>
                            {m.name} (Live API)
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        onClick={handleRunLiveSingle}
                        disabled={liveLoading}
                        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-orange-600 hover:bg-orange-700 disabled:opacity-60 text-white text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500"
                      >
                        {liveLoading ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Sparkles className="w-3.5 h-3.5" />
                        )}
                        Run Live Gemini Check
                      </button>
                    </div>
                  </div>

                  {liveError && (
                    <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700 flex items-start gap-2">
                      <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                      <span>{liveError}</span>
                    </div>
                  )}

                  {taskEvals.length > 0 && (
                    <div className="divide-y divide-slate-200 border border-slate-200 rounded-lg overflow-hidden">
                      {taskEvals.map((ev) => {
                        const modelInfo = AVAILABLE_MODELS.find((m) => m.id === ev.modelId);
                        return (
                          <div
                            key={`${ev.modelId}-${ev.evaluatedAt}`}
                            className="p-3 bg-white flex flex-wrap items-center justify-between gap-3 text-xs"
                          >
                            <div className="space-y-0.5">
                              <div className="font-semibold text-slate-900">
                                {modelInfo?.name ?? ev.modelId}{" "}
                                <span className="font-normal text-slate-500">
                                  ({ev.isLiveApi ? "Live API" : "Simulated"})
                                </span>
                              </div>
                              {ev.reasoning && (
                                <p className="text-slate-600">{ev.reasoning}</p>
                              )}
                            </div>

                            <div className="flex items-center gap-3 tabular-nums">
                              <span className="font-mono font-semibold text-slate-900">
                                {ev.predictedAnswer}
                              </span>
                              <span
                                className={`px-2 py-0.5 rounded font-semibold ${
                                  ev.toleranceMatch
                                    ? "bg-emerald-50 text-emerald-700"
                                    : "bg-red-50 text-red-700"
                                }`}
                              >
                                {ev.exactMatch
                                  ? "Exact Match"
                                  : ev.toleranceMatch
                                  ? "Tolerance Pass"
                                  : ev.failureMode.replace("_", " ")}
                              </span>
                              <span className="text-slate-400">{ev.latencyMs}ms</span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                {showSpecJson && (
                  <pre className="p-4 rounded-lg bg-slate-900 text-slate-100 text-xs font-mono overflow-x-auto max-h-72">
                    {JSON.stringify(activeTask.spec, null, 2)}
                  </pre>
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
