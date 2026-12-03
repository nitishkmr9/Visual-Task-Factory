import {
  ChartDistractors,
  ChartSpec,
  ChartStylePreset,
  ChartType,
  ClutterLevel,
  DataPoint,
  Difficulty,
} from "../types/factory";

export function createRng(seed: number): () => number {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function pick<T>(rng: () => number, items: T[]): T {
  return items[Math.floor(rng() * items.length)];
}

interface DomainScenario {
  domain: string;
  titles: string[];
  xAxisLabel: string;
  yAxisLabel: string;
  unit: string;
  seriesName: string;
  decoyName: string;
  categoriesPool: string[][];
  valueRange: [number, number];
  thresholdLabel: string;
}

const SCENARIOS: DomainScenario[] = [
  {
    domain: "Financial Reporting",
    titles: [
      "Quarterly Operating Revenue by Division",
      "Regional Gross Margin Contribution",
      "Fiscal Year Capital Expenditure Allocation",
      "Operating Expense Breakdown by Segment",
    ],
    xAxisLabel: "Business Unit",
    yAxisLabel: "Revenue ($M)",
    unit: "$M",
    seriesName: "FY26 Actual",
    decoyName: "FY25 Prior",
    categoriesPool: [
      ["North America", "EMEA", "APAC", "LATAM", "Enterprise"],
      ["Cloud Ops", "Core SaaS", "Advisory", "Hardware", "Licensing", "Support"],
      ["Q1", "Q2", "Q3", "Q4", "Q1 Est", "Q2 Est"],
    ],
    valueRange: [18, 96],
    thresholdLabel: "Budget Target",
  },
  {
    domain: "Clinical & Health Analytics",
    titles: [
      "Hospital Readmission Rate by Department",
      "Monthly Patient Screening Throughput",
      "Clinical Trial Cohort Adherence Index",
      "Regional Vaccination Coverage Share",
    ],
    xAxisLabel: "Clinical Cohort",
    yAxisLabel: "Index Score",
    unit: "pts",
    seriesName: "Observed Cohort",
    decoyName: "Control Baseline",
    categoriesPool: [
      ["Cardiology", "Oncology", "Neurology", "Pediatrics", "Primary Care"],
      ["Jan", "Feb", "Mar", "Apr", "May", "Jun"],
      ["Clinic A", "Clinic B", "Clinic C", "Clinic D", "Clinic E"],
    ],
    valueRange: [15, 92],
    thresholdLabel: "Clinical Benchmark",
  },
  {
    domain: "Energy & Public Policy",
    titles: [
      "Grid Generation Capacity by Source",
      "Municipal Transit Ridership Growth",
      "Regional Emissions Reduction Progress",
      "Public Infrastructure Grant Distribution",
    ],
    xAxisLabel: "Sector / Region",
    yAxisLabel: "Output (GW)",
    unit: "GW",
    seriesName: "2026 Capacity",
    decoyName: "2024 Baseline",
    categoriesPool: [
      ["Solar PV", "Wind", "Hydro", "Natural Gas", "Nuclear", "Storage"],
      ["Metro North", "Central", "Harbor", "Westside", "Suburban"],
      ["2021", "2022", "2023", "2024", "2025", "2026"],
    ],
    valueRange: [12, 88],
    thresholdLabel: "Policy Mandate",
  },
  {
    domain: "SaaS & Product Telemetry",
    titles: [
      "API Endpoint Throughput by Service",
      "Customer Retention Cohort Performance",
      "Weekly Active Workspace Adoption",
      "Inference Latency Distribution by Tier",
    ],
    xAxisLabel: "Service Module",
    yAxisLabel: "Throughput (k/s)",
    unit: "k/s",
    seriesName: "Production v4",
    decoyName: "Staging v3",
    categoriesPool: [
      ["Auth", "Ingest", "Query", "Export", "Webhooks", "Billing"],
      ["Wk 1", "Wk 2", "Wk 3", "Wk 4", "Wk 5", "Wk 6"],
      ["Starter", "Growth", "Scale", "Enterprise", "Dedicated"],
    ],
    valueRange: [14, 94],
    thresholdLabel: "SLA Threshold",
  },
  {
    domain: "Supply Chain & Logistics",
    titles: [
      "Port Container Turnaround Volume",
      "Warehouse Fulfillment Efficiency",
      "Freight Carrier On-Time Delivery",
      "Inventory Turnover Across Hubs",
    ],
    xAxisLabel: "Distribution Hub",
    yAxisLabel: "Units (k)",
    unit: "k",
    seriesName: "Current Cycle",
    decoyName: "Prior Cycle",
    categoriesPool: [
      ["Rotterdam", "Singapore", "Long Beach", "Busan", "Antwerp"],
      ["Hub East", "Hub Central", "Hub West", "Hub South", "Hub North"],
      ["May", "Jun", "Jul", "Aug", "Sep", "Oct"],
    ],
    valueRange: [20, 95],
    thresholdLabel: "Target Quota",
  },
];

const PALETTES: string[][] = [
  ["#EA580C", "#0F172A", "#0284C7", "#16A34A", "#D97706", "#64748B"],
  ["#2563EB", "#DC2626", "#059669", "#D97706", "#7C3AED", "#475569"],
  ["#0F766E", "#EA580C", "#1D4ED8", "#B45309", "#334155", "#65A30D"],
  ["#1E293B", "#F97316", "#0EA5E9", "#10B981", "#EAB308", "#94A3B8"],
];

const STYLE_PRESETS: ChartStylePreset[] = [
  "editorial_report",
  "matplotlib_classic",
  "plotly_modern",
  "scientific_journal",
];

const FONT_FAMILIES = [
  '"DM Sans", sans-serif',
  '"Plus Jakarta Sans", sans-serif',
  'Georgia, serif',
  '"JetBrains Mono", monospace',
];

export function generateChartSpec(
  seed: number,
  chartType: ChartType,
  difficulty: Difficulty,
  forceAmbiguousMode: "none" | "near_tie" | "unlabeled_pie" = "none"
): ChartSpec {
  const rng = createRng(seed);
  const scenario = pick(rng, SCENARIOS);
  const title = pick(rng, scenario.titles);
  const palette = pick(rng, PALETTES);
  const stylePreset = pick(rng, STYLE_PRESETS);
  const fontFamily = pick(rng, FONT_FAMILIES);

  const clutterLevel: ClutterLevel =
    difficulty === "easy"
      ? pick(rng, ["low", "low", "medium"])
      : difficulty === "medium"
      ? pick(rng, ["low", "medium", "medium", "high"])
      : pick(rng, ["medium", "high", "high"]);

  let categories = [...pick(rng, scenario.categoriesPool)];
  const targetLen =
    chartType === "pie"
      ? difficulty === "easy"
        ? 4
        : 5
      : difficulty === "easy"
      ? 4
      : difficulty === "medium"
      ? 5
      : Math.min(6, categories.length);
  categories = categories.slice(0, targetLen);

  // Use clean integer steps for readable ground-truth charts
  const [minV, maxV] = scenario.valueRange;
  let data: DataPoint[] = [];

  if (chartType === "pie") {
    // Generate percentages summing cleanly to 100
    const rawWeights = categories.map(() => 10 + Math.floor(rng() * 35));
    const sum = rawWeights.reduce((acc, v) => acc + v, 0);
    const rounded = rawWeights.map((w) => Math.max(8, Math.round((w / sum) * 100)));
    const diff = 100 - rounded.reduce((a, b) => a + b, 0);
    rounded[0] += diff;

    // Ensure distinct values unless intentionally testing near-tie rejection
    for (let i = 1; i < rounded.length; i++) {
      if (Math.abs(rounded[i] - rounded[0]) < 3) {
        if (rounded[0] > 18) {
          rounded[0] += 3;
          rounded[i] -= 3;
        }
      }
    }

    if (forceAmbiguousMode === "near_tie" && rounded.length >= 2) {
      const avg = Math.round((rounded[0] + rounded[1]) / 2);
      rounded[0] = avg;
      rounded[1] = avg + 1;
      const fixDiff = 100 - rounded.reduce((a, b) => a + b, 0);
      rounded[rounded.length - 1] += fixDiff;
    }

    data = categories.map((label, idx) => ({
      label,
      value: rounded[idx],
    }));
  } else if (chartType === "scatter") {
    data = categories.map((label, idx) => ({
      label,
      xValue: (idx + 1) * 15 + Math.floor(rng() * 8),
      value: Math.round((minV + rng() * (maxV - minV)) / 2) * 2,
    }));
  } else {
    // Bar or Line: ensure values are multiples of 2 or 5 on easy/medium so axis reading is crisp
    const stepQuant = difficulty === "easy" ? 5 : 2;
    const rawVals = categories.map(() => {
      const raw = minV + rng() * (maxV - minV);
      return Math.max(stepQuant * 2, Math.round(raw / stepQuant) * stepQuant);
    });

    // Enforce clear separation for max/min unless near-tie test
    if (forceAmbiguousMode === "near_tie" && rawVals.length >= 2) {
      const top = Math.max(...rawVals);
      rawVals[0] = top;
      rawVals[1] = top - 1;
    } else {
      // Ensure top two aren't accidentally within 2 units
      const sorted = [...rawVals].sort((a, b) => b - a);
      if (sorted.length >= 2 && sorted[0] - sorted[1] < 6) {
        const maxIdx = rawVals.indexOf(sorted[0]);
        rawVals[maxIdx] = Math.min(98, rawVals[maxIdx] + 6);
      }
    }

    data = categories.map((label, idx) => ({
      label,
      value: rawVals[idx],
    }));
  }

  const maxDataVal = Math.max(...data.map((d) => d.value));
  const yMax =
    chartType === "pie"
      ? 100
      : Math.ceil((maxDataVal + 12) / 20) * 20;
  const yMin = 0;
  const yStep = yMax <= 60 ? 10 : 20;

  const showDataLabels =
    forceAmbiguousMode === "unlabeled_pie"
      ? false
      : chartType === "pie"
      ? true
      : difficulty === "easy"
      ? true
      : rng() > 0.35;

  const distractors: ChartDistractors = {};
  if (clutterLevel === "medium" || clutterLevel === "high") {
    const thresholdVal = Math.round((yMax * (0.45 + rng() * 0.2)) / 5) * 5;
    distractors.thresholdLine = {
      label: `${scenario.thresholdLabel}: ${thresholdVal}${chartType === "pie" ? "%" : ""}`,
      value: thresholdVal,
      color: "#64748B",
    };
  }
  if (
    clutterLevel === "high" &&
    (chartType === "bar" || chartType === "line")
  ) {
    distractors.decoySeries = {
      name: scenario.decoyName,
      values: data.map((d) =>
        Math.max(6, Math.round((d.value * (0.55 + rng() * 0.35)) / 2) * 2)
      ),
      color: "#94A3B8",
    };
    if (rng() > 0.45) {
      distractors.watermarkText = pick(rng, ["DRAFT AUDIT", "INTERNAL", "FY26 REVIEW"]);
    }
  }
  if (clutterLevel !== "low" && chartType !== "pie") {
    const targetIdx = Math.floor(rng() * data.length);
    distractors.calloutTargetIndex = targetIdx;
    distractors.calloutText = `Audit note: ${data[targetIdx].label} verified`;
  }

  return {
    seed,
    domain: scenario.domain,
    chartType,
    title,
    subtitle:
      clutterLevel !== "low"
        ? `${scenario.domain} · ${scenario.seriesName}`
        : undefined,
    xAxisLabel: chartType === "scatter" ? "Efficiency Index" : scenario.xAxisLabel,
    yAxisLabel: chartType === "pie" ? "Share (%)" : scenario.yAxisLabel,
    unit: chartType === "pie" ? "%" : scenario.unit,
    seriesName: scenario.seriesName,
    data,
    colors: palette,
    stylePreset,
    fontFamily,
    gridStyle:
      stylePreset === "plotly_modern"
        ? "horizontal"
        : clutterLevel === "high"
        ? "both"
        : "horizontal",
    legendPosition:
      distractors.decoySeries || chartType === "pie"
        ? pick(rng, ["top", "bottom"])
        : clutterLevel === "low"
        ? "none"
        : "top",
    showDataLabels,
    rotateXLabels: categories.some((c) => c.length > 8) || clutterLevel === "high",
    yMin,
    yMax,
    yStep,
    difficulty,
    clutterLevel,
    distractors,
  };
}
