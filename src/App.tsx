import { useCallback, useMemo, useRef, useState } from "react";
import {
  LayoutDashboard,
  Grid,
  Trophy,
  Activity,
  Download,
  BookOpen,
  Play,
} from "lucide-react";
import {
  BatchGenerationConfig,
  TaskEvaluationResult,
  VisualTask,
} from "./types/factory";
import { generateTaskBatch } from "./engine/batchPipeline";
import {
  AVAILABLE_MODELS,
  evaluateTaskLive,
  gradePrediction,
  runSimulatedBaseline,
} from "./engine/evaluator";
import { OverviewPanel } from "./components/OverviewPanel";
import { TaskBrowser } from "./components/TaskBrowser";
import { LeaderboardPanel } from "./components/LeaderboardPanel";
import { WeaknessAnalysis } from "./components/WeaknessAnalysis";
import { ReviewExportPanel } from "./components/ReviewExportPanel";
import { ReadmePanel } from "./components/ReadmePanel";

type ActiveTab =
  | "overview"
  | "tasks"
  | "leaderboard"
  | "weakness"
  | "export"
  | "readme";

const NAV_ITEMS: { id: ActiveTab; label: string; icon: typeof LayoutDashboard }[] = [
  { id: "overview", label: "Pipeline Overview", icon: LayoutDashboard },
  { id: "tasks", label: "Task Browser", icon: Grid },
  { id: "leaderboard", label: "Model Leaderboard", icon: Trophy },
  { id: "weakness", label: "Weakness & Errors", icon: Activity },
  { id: "export", label: "Review & Export", icon: Download },
  { id: "readme", label: "Methodology", icon: BookOpen },
];

export default function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>("overview");

  const [initialData] = useState(() => {
    const initialConfig: BatchGenerationConfig = {
      count: 50,
      chartTypes: ["bar", "line", "pie"],
      difficultyMix: "balanced",
      seedOffset: 1,
    };
    const batch = generateTaskBatch(initialConfig);
    const evals: TaskEvaluationResult[] = AVAILABLE_MODELS.flatMap((m) =>
      runSimulatedBaseline(batch.tasks, m.id, 2.5)
    );
    return { initialConfig, batch, evals };
  });

  const [batchConfig, setBatchConfig] = useState<BatchGenerationConfig>(
    initialData.initialConfig
  );
  const [tasks, setTasks] = useState<VisualTask[]>(initialData.batch.tasks);
  const [rejected, setRejected] = useState<
    ReturnType<typeof generateTaskBatch>["rejected"]
  >(initialData.batch.rejected);
  const [totalAttempted, setTotalAttempted] = useState(
    initialData.batch.totalAttempted
  );
  const [generationMs, setGenerationMs] = useState(initialData.batch.durationMs);
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(
    initialData.batch.tasks[0]?.id ?? null
  );

  const [tolerancePct, setTolerancePct] = useState<number>(2.5);
  const [evaluations, setEvaluations] = useState<TaskEvaluationResult[]>(
    initialData.evals
  );
  const [liveRunning, setLiveRunning] = useState(false);
  const [liveProgress, setLiveProgress] = useState<{ done: number; total: number } | null>(
    null
  );
  const [liveError, setLiveError] = useState<string | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);

  const runInitialOrNewBatch = useCallback(
    (cfg: BatchGenerationConfig, tol: number) => {
      const batch = generateTaskBatch(cfg);
      setTasks(batch.tasks);
      setRejected(batch.rejected);
      setTotalAttempted(batch.totalAttempted);
      setGenerationMs(batch.durationMs);
      setSelectedTaskId(batch.tasks[0]?.id ?? null);

      const initialEvals: TaskEvaluationResult[] = AVAILABLE_MODELS.flatMap((m) =>
        runSimulatedBaseline(batch.tasks, m.id, tol)
      );
      setEvaluations(initialEvals);
      setLiveError(null);
    },
    []
  );

  const handleGenerateBatch = () => {
    if (liveRunning) return;
    const nextConfig = {
      ...batchConfig,
      seedOffset: batchConfig.seedOffset + 1,
    };
    setBatchConfig(nextConfig);
    runInitialOrNewBatch(nextConfig, tolerancePct);
  };

  const handleToleranceChange = (newTol: number) => {
    setTolerancePct(newTol);
    const taskMap = new Map(tasks.map((t) => [t.id, t]));
    setEvaluations((prev) =>
      prev.map((ev) => {
        const t = taskMap.get(ev.taskId);
        if (!t) return ev;
        const regraded = gradePrediction(t, ev.predictedAnswer, newTol);
        return {
          ...ev,
          exactMatch: regraded.exactMatch,
          toleranceMatch: regraded.toleranceMatch,
          numericErrorPct: regraded.numericErrorPct,
          failureMode: regraded.failureMode,
        };
      })
    );
  };

  const handleAddSingleEvaluation = (result: TaskEvaluationResult) => {
    setEvaluations((prev) => {
      const filtered = prev.filter(
        (e) => !(e.taskId === result.taskId && e.modelId === result.modelId)
      );
      return [result, ...filtered];
    });
  };

  const handleCancelLiveBatch = () => {
    abortControllerRef.current?.abort();
  };

  const handleRunLiveBatch = async (modelId: string, sampleCount: number) => {
    const subset = tasks.slice(0, Math.min(sampleCount, tasks.length));
    if (subset.length === 0) return;

    const controller = new AbortController();
    abortControllerRef.current = controller;

    setLiveRunning(true);
    setLiveError(null);
    setLiveProgress({ done: 0, total: subset.length });

    let nextIndex = 0;
    let completedCount = 0;
    let fatalError: unknown = null;
    const workerCount = Math.min(3, subset.length);

    const runWorker = async () => {
      while (!controller.signal.aborted && !fatalError) {
        const current = nextIndex++;
        if (current >= subset.length) break;

        const res = await evaluateTaskLive(
          subset[current],
          modelId,
          tolerancePct,
          controller.signal
        );
        completedCount++;
        setLiveProgress({ done: completedCount, total: subset.length });
        setEvaluations((prev) => {
          const filtered = prev.filter(
            (e) => !(e.taskId === res.taskId && e.modelId === res.modelId)
          );
          return [res, ...filtered];
        });
      }
    };

    try {
      await Promise.all(
        Array.from({ length: workerCount }, () =>
          runWorker().catch((err) => {
            if (!fatalError) {
              fatalError = err;
              controller.abort();
            }
          })
        )
      );
      if (fatalError) {
        throw fatalError;
      }
    } catch (err: unknown) {
      if (err instanceof DOMException && err.name === "AbortError") {
        setLiveError(
          `Evaluation cancelled after ${completedCount} of ${subset.length} tasks.`
        );
      } else {
        const msg =
          err instanceof Error ? err.message : "Live Gemini batch evaluation failed.";
        setLiveError(msg);
      }
    } finally {
      abortControllerRef.current = null;
      setLiveRunning(false);
      setLiveProgress(null);
    }
  };

  const handleResetSimulated = () => {
    if (liveRunning) return;
    const fresh = AVAILABLE_MODELS.flatMap((m) =>
      runSimulatedBaseline(tasks, m.id, tolerancePct)
    );
    setEvaluations(fresh);
    setLiveError(null);
  };

  const handleUpdateHumanReview = (
    taskId: string,
    status: "human_approved" | "human_flagged",
    note?: string
  ) => {
    setTasks((prev) =>
      prev.map((t) =>
        t.id === taskId
          ? { ...t, verificationStatus: status, humanReviewNote: note }
          : t
      )
    );
  };

  const activeNavTitle = useMemo(
    () => NAV_ITEMS.find((n) => n.id === activeTab)?.label ?? "Pipeline Overview",
    [activeTab]
  );

  return (
    <div className="min-h-screen flex bg-slate-50 text-slate-900">
      {/* Left Workspace Sidebar */}
      <aside className="hidden md:flex md:w-64 md:flex-col bg-white border-r border-slate-200 shrink-0">
        <div className="h-16 px-6 flex items-center border-b border-slate-200">
          <span className="font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap">
            Visual Task Factory
          </span>
        </div>

        <nav aria-label="Primary sections" className="flex-1 p-4 space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-sm font-medium transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500 ${
                  active
                    ? "bg-orange-50 text-orange-700"
                    : "text-slate-600 hover:bg-slate-50 hover:text-slate-900"
                }`}
              >
                <Icon
                  className={`w-4 h-4 shrink-0 ${
                    active ? "text-orange-600" : "text-slate-400"
                  }`}
                />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-200 text-xs text-slate-500 space-y-1">
          <div className="font-medium text-slate-700">Active Batch</div>
          <div className="tabular-nums">
            {tasks.length} verified tasks · {rejected.length} rejected
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Context Header */}
        <header className="h-16 bg-white border-b border-slate-200 px-6 flex items-center justify-between gap-4 sticky top-0 z-20">
          <div className="flex items-center gap-2 text-sm min-w-0">
            <span className="text-slate-400 hidden sm:inline">Visual Task Factory</span>
            <span className="text-slate-300 hidden sm:inline">/</span>
            <h1 className="font-semibold text-slate-900 truncate">{activeNavTitle}</h1>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={handleGenerateBatch}
              disabled={liveRunning}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-orange-600 hover:bg-orange-700 disabled:opacity-50 text-white text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500"
            >
              <Play className="w-3.5 h-3.5" />
              Generate Batch ({batchConfig.count})
            </button>
          </div>
        </header>

        {/* Mobile Tab Switcher */}
        <div className="md:hidden bg-white border-b border-slate-200 px-4 py-2 flex items-center gap-1 overflow-x-auto">
          {NAV_ITEMS.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveTab(item.id)}
              className={`px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500 ${
                activeTab === item.id
                  ? "bg-orange-50 text-orange-700"
                  : "text-slate-600"
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        {/* Main Viewport */}
        <main className="flex-1 p-6 lg:p-8 max-w-[1360px] w-full mx-auto">
          {activeTab === "overview" && (
            <OverviewPanel
              tasks={tasks}
              rejected={rejected}
              totalAttempted={totalAttempted}
              generationMs={generationMs}
              evaluations={evaluations}
              config={batchConfig}
              liveRunning={liveRunning}
              onConfigChange={setBatchConfig}
              onGenerateBatch={handleGenerateBatch}
              onNavigate={(tab) => setActiveTab(tab)}
              onSelectTask={(id) => setSelectedTaskId(id)}
            />
          )}

          {activeTab === "tasks" && (
            <TaskBrowser
              tasks={tasks}
              selectedTaskId={selectedTaskId}
              onSelectTask={setSelectedTaskId}
              evaluations={evaluations}
              onAddEvaluation={handleAddSingleEvaluation}
            />
          )}

          {activeTab === "leaderboard" && (
            <LeaderboardPanel
              tasks={tasks}
              evaluations={evaluations}
              tolerancePct={tolerancePct}
              onToleranceChange={handleToleranceChange}
              onRunLiveBatch={handleRunLiveBatch}
              onCancelLiveBatch={handleCancelLiveBatch}
              onResetSimulated={handleResetSimulated}
              liveRunning={liveRunning}
              liveProgress={liveProgress}
              liveError={liveError}
            />
          )}

          {activeTab === "weakness" && (
            <WeaknessAnalysis
              tasks={tasks}
              evaluations={evaluations}
              onInspectTask={(taskId) => {
                setSelectedTaskId(taskId);
                setActiveTab("tasks");
              }}
            />
          )}

          {activeTab === "export" && (
            <ReviewExportPanel
              tasks={tasks}
              rejected={rejected}
              onUpdateHumanReview={handleUpdateHumanReview}
            />
          )}

          {activeTab === "readme" && <ReadmePanel />}
        </main>
      </div>
    </div>
  );
}
