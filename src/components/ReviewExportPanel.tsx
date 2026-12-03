import React, { useMemo, useState } from "react";
import {
  CheckCircle2,
  Download,
  FileJson,
  Flag,
  ShieldAlert,
  Loader2,
  AlertCircle,
} from "lucide-react";
import { RejectedCandidate, VisualTask } from "../types/factory";
import {
  buildTasksJsonl,
  exportDatasetZip,
  triggerFileDownload,
} from "../engine/datasetExporter";

interface ReviewExportPanelProps {
  tasks: VisualTask[];
  rejected: RejectedCandidate[];
  onUpdateHumanReview: (
    taskId: string,
    status: "human_approved" | "human_flagged",
    note?: string
  ) => void;
}

export const ReviewExportPanel: React.FC<ReviewExportPanelProps> = ({
  tasks,
  rejected,
  onUpdateHumanReview,
}) => {
  const [zipLoading, setZipLoading] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);

  const reviewSample = useMemo(() => {
    return tasks.slice(0, 8);
  }, [tasks]);

  const jsonlPreview = useMemo(() => {
    return buildTasksJsonl(tasks.slice(0, 3));
  }, [tasks]);

  const handleDownloadZip = async () => {
    setZipLoading(true);
    setExportError(null);
    try {
      const blob = await exportDatasetZip(tasks);
      triggerFileDownload(blob, "visual-task-factory-dataset.zip");
    } catch (err: unknown) {
      setExportError(
        err instanceof Error ? err.message : "Failed to build dataset ZIP archive."
      );
    } finally {
      setZipLoading(false);
    }
  };

  const handleDownloadJsonl = () => {
    setExportError(null);
    try {
      const content = buildTasksJsonl(tasks);
      triggerFileDownload(content, "tasks.jsonl", "application/x-ndjson");
    } catch (err: unknown) {
      setExportError(
        err instanceof Error ? err.message : "Failed to export tasks.jsonl."
      );
    }
  };

  return (
    <div className="space-y-6">
      {/* Dataset Export Section */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div>
            <h2 className="text-lg font-bold text-slate-900">
              Dataset Export (images/ + tasks.jsonl)
            </h2>
            <p className="text-xs text-slate-600 mt-0.5">
              Download the complete benchmark bundle including {tasks.length} rendered PNG chart
              images, structured specs, skill tags, and verification audit metadata.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={handleDownloadZip}
              disabled={zipLoading || tasks.length === 0}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-orange-600 hover:bg-orange-700 disabled:opacity-60 text-white text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500"
            >
              {zipLoading ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Download className="w-4 h-4" />
              )}
              Download Dataset ZIP
            </button>
            <button
              type="button"
              onClick={handleDownloadJsonl}
              disabled={tasks.length === 0}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 disabled:opacity-50 text-slate-800 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500"
            >
              <FileJson className="w-4 h-4 text-slate-500" />
              Download tasks.jsonl
            </button>
          </div>
        </div>

        {exportError && (
          <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700 flex items-start gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{exportError}</span>
          </div>
        )}

        <div className="bg-slate-900 rounded-lg p-4 overflow-x-auto">
          <div className="text-[11px] font-mono text-slate-400 mb-2">
            Preview: tasks.jsonl (first 3 records)
          </div>
          <pre className="text-xs font-mono text-slate-100 whitespace-pre">
            {jsonlPreview}
          </pre>
        </div>
      </section>

      {/* Human-Review Sample Queue */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-base font-semibold text-slate-900">
              Human-Review Audit Sample ({reviewSample.length} Tasks)
            </h3>
            <p className="text-xs text-slate-500">
              Spot-check automated validation by approving or flagging sampled items before export
            </p>
          </div>
          <div className="text-xs text-slate-600 tabular-nums">
            Approved:{" "}
            <span className="font-semibold text-emerald-700">
              {tasks.filter((t) => t.verificationStatus === "human_approved").length}
            </span>
            <span aria-hidden="true"> · </span>
            Flagged:{" "}
            <span className="font-semibold text-red-700">
              {tasks.filter((t) => t.verificationStatus === "human_flagged").length}
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {reviewSample.map((task) => (
            <div
              key={task.id}
              className="border border-slate-200 rounded-xl p-4 flex flex-col justify-between gap-3 bg-slate-50/40"
            >
              <div className="flex gap-3">
                <img
                  src={task.imageDataUrl}
                  alt={task.spec.title}
                  className="w-28 h-20 object-contain bg-white rounded-lg border border-slate-200 shrink-0"
                />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-bold tracking-wider text-orange-600 uppercase">
                      QUESTION
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold border ${
                        task.verificationStatus === "human_flagged"
                          ? "bg-red-50 border-red-200 text-red-700"
                          : "bg-emerald-50 border-emerald-200 text-emerald-700"
                      }`}
                    >
                      <CheckCircle2 className="w-3 h-3" />
                      {task.verificationStatus === "human_approved"
                        ? "HUMAN APPROVED"
                        : task.verificationStatus === "human_flagged"
                        ? "FLAGGED"
                        : "VERIFIED"}
                    </span>
                  </div>
                  <p className="mt-1 text-xs font-medium text-slate-900 line-clamp-2">
                    {task.question}
                  </p>
                  <div className="mt-1.5 text-xs font-mono font-bold text-slate-900 tabular-nums">
                    Answer: {task.referenceAnswer}
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between pt-2 border-t border-slate-200/70">
                <span className="text-[11px] font-mono text-slate-500">
                  {task.id} · err {task.verificationChecks.maxGeometryErrorPct}%
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    aria-label={`Approve task ${task.id}`}
                    onClick={() =>
                      onUpdateHumanReview(
                        task.id,
                        "human_approved",
                        "Verified clear visual evidence"
                      )
                    }
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded text-xs font-medium transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 ${
                      task.verificationStatus === "human_approved"
                        ? "bg-emerald-600 text-white"
                        : "bg-white border border-slate-200 text-slate-700 hover:bg-emerald-50"
                    }`}
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Approve
                  </button>
                  <button
                    type="button"
                    aria-label={`Flag task ${task.id}`}
                    onClick={() =>
                      onUpdateHumanReview(
                        task.id,
                        "human_flagged",
                        "Flagged during human sample review"
                      )
                    }
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded text-xs font-medium transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500 ${
                      task.verificationStatus === "human_flagged"
                        ? "bg-red-600 text-white"
                        : "bg-white border border-slate-200 text-slate-700 hover:bg-red-50"
                    }`}
                  >
                    <Flag className="w-3.5 h-3.5" />
                    Flag
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Rejected Ambiguous Candidates Audit Log */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 text-amber-600" />
            <h3 className="text-base font-semibold text-slate-900">
              Rejected Ambiguous Candidates ({rejected.length})
            </h3>
          </div>
          <span className="text-xs text-slate-500">
            Filtered automatically before dataset admission
          </span>
        </div>

        {rejected.length === 0 ? (
          <div className="p-6 text-xs text-slate-500">
            All generated candidates passed all 4 validation gates.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                  <th className="py-2.5 px-6">Candidate</th>
                  <th className="py-2.5 px-4">Chart</th>
                  <th className="py-2.5 px-4">Failed Gate</th>
                  <th className="py-2.5 px-6">Rejection Reason</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rejected.map((item) => (
                  <tr key={item.id}>
                    <td className="py-3 px-6 font-mono text-slate-700">{item.id}</td>
                    <td className="py-3 px-4 capitalize text-slate-700">
                      {item.chartType} · {item.difficulty}
                    </td>
                    <td className="py-3 px-4 font-semibold text-amber-700 capitalize">
                      {item.failedGate}
                    </td>
                    <td className="py-3 px-6 text-slate-600">{item.reason}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
};
