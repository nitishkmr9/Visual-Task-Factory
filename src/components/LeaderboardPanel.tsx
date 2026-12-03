import React, { useMemo, useState } from "react";
import { Play, Loader2, AlertCircle, RefreshCw, X } from "lucide-react";
import {
  ChartType,
  Difficulty,
  TaskEvaluationResult,
  VisualTask,
} from "../types/factory";
import { AVAILABLE_MODELS } from "../engine/evaluator";

interface LeaderboardPanelProps {
  tasks: VisualTask[];
  evaluations: TaskEvaluationResult[];
  tolerancePct: number;
  onToleranceChange: (tol: number) => void;
  onRunLiveBatch: (modelId: string, sampleCount: number) => Promise<void>;
  onCancelLiveBatch: () => void;
  onResetSimulated: () => void;
  liveRunning: boolean;
  liveProgress: { done: number; total: number } | null;
  liveError: string | null;
}

export const LeaderboardPanel: React.FC<LeaderboardPanelProps> = ({
  tasks,
  evaluations,
  tolerancePct,
  onToleranceChange,
  onRunLiveBatch,
  onCancelLiveBatch,
  onResetSimulated,
  liveRunning,
  liveProgress,
  liveError,
}) => {
  const [selectedLiveModel, setSelectedLiveModel] = useState("gemini-4-hydrogen");
  const [sampleSize, setSampleSize] = useState(10);

  const leaderboardRows = useMemo(() => {
    return AVAILABLE_MODELS.map((model) => {
      const rows = evaluations.filter((e) => e.modelId === model.id);
      const count = rows.length;
      const exactCount = rows.filter((r) => r.exactMatch).length;
      const tolCount = rows.filter((r) => r.toleranceMatch).length;
      const numericErrs = rows
        .map((r) => r.numericErrorPct)
        .filter((v): v is number => v !== null);
      const avgErr =
        numericErrs.length > 0
          ? numericErrs.reduce((a, b) => a + b, 0) / numericErrs.length
          : 0;
      const avgLatency =
        count > 0 ? rows.reduce((a, b) => a + b.latencyMs, 0) / count : 0;
      const liveCount = rows.filter((r) => r.isLiveApi).length;

      return {
        model,
        count,
        liveCount,
        exactPct: count > 0 ? (exactCount / count) * 100 : 0,
        tolPct: count > 0 ? (tolCount / count) * 100 : 0,
        avgErrPct: avgErr,
        avgLatencyMs: Math.round(avgLatency),
      };
    }).sort((a, b) => b.tolPct - a.tolPct);
  }, [evaluations]);

  const taskMap = useMemo(() => {
    return new Map(tasks.map((t) => [t.id, t]));
  }, [tasks]);

  const chartTypesPresent: ChartType[] = useMemo(() => {
    return Array.from(new Set(tasks.map((t) => t.spec.chartType)));
  }, [tasks]);

  const difficulties: Difficulty[] = ["easy", "medium", "hard"];

  return (
    <div className="space-y-6">
      {/* Evaluation Runner Bar */}
      <section className="bg-white border border-slate-200 rounded-xl p-6">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div>
            <h2 className="text-lg font-bold text-slate-900">
              Multimodal Evaluation Harness
            </h2>
            <p className="text-xs text-slate-600 mt-0.5">
              Grades model responses using normalized exact match plus numeric tolerance. Run live
              Gemini multimodal evaluation on rendered PNG charts or inspect baseline benchmarks.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <select
              aria-label="Live evaluation model"
              value={selectedLiveModel}
              onChange={(e) => setSelectedLiveModel(e.target.value)}
              disabled={liveRunning}
              className="px-3 py-2 text-xs font-medium bg-white border border-slate-200 rounded-lg text-slate-800"
            >
              {AVAILABLE_MODELS.filter((m) => m.mode === "live_api").map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name} (Live API)
                </option>
              ))}
            </select>

            <select
              aria-label="Sample size"
              value={sampleSize}
              onChange={(e) => setSampleSize(Number(e.target.value))}
              disabled={liveRunning}
              className="px-3 py-2 text-xs font-medium bg-white border border-slate-200 rounded-lg text-slate-800"
            >
              <option value={5}>Sample: 5 tasks</option>
              <option value={10}>Sample: 10 tasks</option>
              <option value={25}>Sample: 25 tasks</option>
              <option value={tasks.length}>Full batch ({tasks.length} tasks)</option>
            </select>

            <select
              aria-label="Numeric tolerance"
              value={tolerancePct}
              onChange={(e) => onToleranceChange(Number(e.target.value))}
              disabled={liveRunning}
              className="px-3 py-2 text-xs font-medium bg-white border border-slate-200 rounded-lg text-slate-800"
            >
              <option value={1}>Tolerance: ±1%</option>
              <option value={2.5}>Tolerance: ±2.5%</option>
              <option value={5}>Tolerance: ±5%</option>
            </select>

            <button
              type="button"
              onClick={() => onRunLiveBatch(selectedLiveModel, sampleSize)}
              disabled={liveRunning || tasks.length === 0}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-orange-600 hover:bg-orange-700 disabled:opacity-60 text-white text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500"
            >
              {liveRunning ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Play className="w-3.5 h-3.5" />
              )}
              {liveRunning && liveProgress
                ? `Evaluating ${liveProgress.done}/${liveProgress.total}...`
                : "Run Live Gemini Eval"}
            </button>

            {liveRunning ? (
              <button
                type="button"
                onClick={onCancelLiveBatch}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-red-200 bg-red-50 hover:bg-red-100 text-red-700 text-xs font-medium cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500"
              >
                <X className="w-3.5 h-3.5" />
                Cancel
              </button>
            ) : (
              <button
                type="button"
                onClick={onResetSimulated}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-medium cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Re-run Baselines
              </button>
            )}
          </div>
        </div>

        {liveError && (
          <div className="mt-4 p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700 flex items-start gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <div>
              <span className="font-semibold">Live API Status: </span>
              <span>{liveError}</span>
            </div>
          </div>
        )}
      </section>

      {/* Model Leaderboard Table */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
          <h3 className="text-base font-semibold text-slate-900">Model Leaderboard</h3>
          <span className="text-xs text-slate-500 tabular-nums">
            Grading tolerance: ±{tolerancePct}%
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                <th className="py-3 px-6">Model</th>
                <th className="py-3 px-4">Evaluation Mode</th>
                <th className="py-3 px-4 text-right">Tasks</th>
                <th className="py-3 px-4 text-right">Tolerance Accuracy</th>
                <th className="py-3 px-4 text-right">Exact Match</th>
                <th className="py-3 px-4 text-right">Mean Numeric Error</th>
                <th className="py-3 px-6 text-right">Avg Latency</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 text-sm">
              {leaderboardRows.map((row, idx) => (
                <tr key={row.model.id} className="hover:bg-slate-50/70 transition-colors">
                  <td className="py-3.5 px-6">
                    <div className="flex items-center gap-3">
                      <span className="w-5 text-xs font-mono font-semibold text-slate-400 tabular-nums">
                        #{idx + 1}
                      </span>
                      <div>
                        <div className="font-semibold text-slate-900">{row.model.name}</div>
                        <div className="text-xs text-slate-500">{row.model.provider}</div>
                      </div>
                    </div>
                  </td>
                  <td className="py-3.5 px-4 text-xs text-slate-600">
                    {row.liveCount > 0 ? (
                      <span className="font-medium text-emerald-700">
                        Live API ({row.liveCount} real / {row.count} total)
                      </span>
                    ) : (
                      <span>
                        {row.model.mode === "live_api"
                          ? "Simulated Preview (ready for Live API)"
                          : "Simulated Baseline"}
                      </span>
                    )}
                  </td>
                  <td className="py-3.5 px-4 text-right font-mono text-xs text-slate-700 tabular-nums">
                    {row.count}
                  </td>
                  <td className="py-3.5 px-4 text-right">
                    <div className="inline-flex items-center gap-2.5 justify-end">
                      <div className="w-20 h-2 bg-slate-100 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-orange-600 rounded-full"
                          style={{ width: `${Math.min(100, row.tolPct)}%` }}
                        />
                      </div>
                      <span className="font-mono font-semibold text-slate-900 tabular-nums w-14 text-right">
                        {row.tolPct.toFixed(1)}%
                      </span>
                    </div>
                  </td>
                  <td className="py-3.5 px-4 text-right font-mono text-xs text-slate-700 tabular-nums">
                    {row.exactPct.toFixed(1)}%
                  </td>
                  <td className="py-3.5 px-4 text-right font-mono text-xs text-slate-700 tabular-nums">
                    {row.avgErrPct.toFixed(2)}%
                  </td>
                  <td className="py-3.5 px-6 text-right font-mono text-xs text-slate-500 tabular-nums">
                    {row.avgLatencyMs} ms
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Accuracy by Chart Type & Difficulty */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <h3 className="text-base font-semibold text-slate-900">
            Accuracy by Chart Type
          </h3>
          <div className="space-y-4">
            {chartTypesPresent.map((ct) => {
              const ctTaskIds = new Set(
                tasks.filter((t) => t.spec.chartType === ct).map((t) => t.id)
              );
              return (
                <div key={ct} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-slate-800 capitalize">{ct} Charts</span>
                    <span className="text-slate-500 tabular-nums">{ctTaskIds.size} tasks</span>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    {AVAILABLE_MODELS.map((m) => {
                      const modelRows = evaluations.filter(
                        (e) => e.modelId === m.id && ctTaskIds.has(e.taskId)
                      );
                      const acc =
                        modelRows.length > 0
                          ? (modelRows.filter((r) => r.toleranceMatch).length /
                              modelRows.length) *
                            100
                          : 0;
                      return (
                        <div
                          key={m.id}
                          className="flex items-center justify-between px-3 py-1.5 bg-slate-50 rounded-lg text-xs"
                        >
                          <span className="text-slate-600 truncate pr-2">{m.name}</span>
                          <span className="font-mono font-semibold text-slate-900 tabular-nums">
                            {acc.toFixed(0)}%
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <h3 className="text-base font-semibold text-slate-900">
            Accuracy by Difficulty Tier
          </h3>
          <div className="space-y-4">
            {difficulties.map((diff) => {
              const diffIds = new Set(
                tasks.filter((t) => t.difficulty === diff).map((t) => t.id)
              );
              return (
                <div key={diff} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-slate-800 capitalize">
                      {diff} Difficulty
                    </span>
                    <span className="text-slate-500 tabular-nums">{diffIds.size} tasks</span>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    {AVAILABLE_MODELS.map((m) => {
                      const modelRows = evaluations.filter(
                        (e) =>
                          e.modelId === m.id &&
                          taskMap.get(e.taskId)?.difficulty === diff
                      );
                      const acc =
                        modelRows.length > 0
                          ? (modelRows.filter((r) => r.toleranceMatch).length /
                              modelRows.length) *
                            100
                          : 0;
                      return (
                        <div
                          key={m.id}
                          className="flex items-center justify-between px-3 py-1.5 bg-slate-50 rounded-lg text-xs"
                        >
                          <span className="text-slate-600 truncate pr-2">{m.name}</span>
                          <span className="font-mono font-semibold text-slate-900 tabular-nums">
                            {acc.toFixed(0)}%
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
};
