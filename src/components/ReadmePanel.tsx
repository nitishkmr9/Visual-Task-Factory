import React from "react";
import { BookOpen, ShieldCheck, AlertTriangle, BarChart3 } from "lucide-react";

export const ReadmePanel: React.FC = () => {
  return (
    <div className="max-w-4xl space-y-6">
      <section className="bg-white border border-slate-200 rounded-xl p-8 space-y-4">
        <div className="flex items-center gap-2 text-xs font-semibold tracking-wider text-orange-600 uppercase">
          <BookOpen className="w-4 h-4" />
          Documentation & Methodology
        </div>
        <h2 className="text-2xl font-bold text-slate-900">
          Visual Task Factory: Independent Synthetic Chart Evaluation
        </h2>
        <p className="text-sm text-slate-600 leading-relaxed">
          Visual Task Factory is an automated benchmark generation and multimodal evaluation
          pipeline targeting real-world chart understanding across bar, line, pie, and scatter
          visualizations. Rather than relying on crowd-labeled screenshots or LLM-authored
          answers, every image, question, and ground-truth answer is constructed deterministically
          from a shared structured specification.
        </p>
      </section>

      <section className="bg-white border border-slate-200 rounded-xl p-7 space-y-3">
        <div className="flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 text-orange-600" />
          <h3 className="text-base font-semibold text-slate-900">
            1. Why Chart-Reading Errors Matter
          </h3>
        </div>
        <p className="text-sm text-slate-600 leading-relaxed">
          In corporate earnings decks, clinical trial summaries, and public policy briefs,
          decision-critical figures frequently appear only inside charts. If a multimodal model
          misreads a bar height by 10%, confuses a dashed industry benchmark line for an observed
          data point, or swaps a secondary comparison series with the primary metric, downstream
          reports propagate silent quantitative falsehoods.
        </p>
      </section>

      <section className="bg-white border border-slate-200 rounded-xl p-7 space-y-3">
        <div className="flex items-center gap-2">
          <BarChart3 className="w-4 h-4 text-orange-600" />
          <h3 className="text-base font-semibold text-slate-900">
            2. How Synthetic Charts Reflect Real Visual Challenges
          </h3>
        </div>
        <p className="text-sm text-slate-600 leading-relaxed">
          Clean textbook charts flatter vision models. To stress-test real analytical workflows,
          our spec generator systematically varies visual styling (editorial, matplotlib-style,
          Plotly-style, scientific journal), typography, gridline density, rotated category
          labels, and deliberate distractors:
        </p>
        <ul className="list-disc pl-5 text-sm text-slate-600 space-y-1.5">
          <li>
            <strong>Benchmark threshold lines:</strong> Dashed reference lines testing whether
            models distinguish target thresholds from plotted bars or vertices.
          </li>
          <li>
            <strong>Decoy comparison series:</strong> Secondary prior-year bars or dashed lines
            testing legend binding and primary-series isolation.
          </li>
          <li>
            <strong>Annotations & watermarks:</strong> Callout notes and subtle diagonal watermarks
            testing occlusion resilience without obscuring target values.
          </li>
          <li>
            <strong>Multi-step visual arithmetic:</strong> Questions requiring reading two separate
            elements and computing exact sums, differences, or net period trends.
          </li>
        </ul>
      </section>

      <section className="bg-white border border-slate-200 rounded-xl p-7 space-y-3">
        <div className="flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-emerald-600" />
          <h3 className="text-base font-semibold text-slate-900">
            3. Independent Verification Without Model Circularity
          </h3>
        </div>
        <p className="text-sm text-slate-600 leading-relaxed">
          No model ever generates a reference answer. Every admitted task must pass four
          deterministic validation gates before entering the benchmark:
        </p>
        <ol className="list-decimal pl-5 text-sm text-slate-600 space-y-1.5">
          <li>
            <strong>Visual Sufficiency Check:</strong> Confirms that numeric answers are visibly
            recoverable from explicit data labels or exact axis gridline alignment.
          </li>
          <li>
            <strong>Independent Recomputation:</strong> A separate deterministic module recomputes
            the reference answer from raw spec JSON and enforces 100% agreement.
          </li>
          <li>
            <strong>Pixel-Geometry Reverse Cross-Check:</strong> Reverse-parses rendered bar pixel
            heights, vertex y-coordinates, and slice sweep angles back into data units, rejecting
            any item exceeding 1% geometric discrepancy or exhibiting overlapping bounding boxes.
          </li>
          <li>
            <strong>Ambiguity Rejection & Human Sample Audit:</strong> Automatically discards
            near-ties (&lt; 3 units separation) and supports human sign-off on stratified samples
            prior to ZIP/JSONL export.
          </li>
        </ol>
      </section>
    </div>
  );
};
