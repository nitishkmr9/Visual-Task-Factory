import {
  ChartSpec,
  LabelBoundingBox,
  ParsedGeometryPrimitive,
  RenderedGeometry,
} from "../types/factory";

interface RenderOutput {
  imageDataUrl: string;
  geometry: RenderedGeometry;
}

function boxesOverlap(a: LabelBoundingBox, b: LabelBoundingBox): boolean {
  const pad = 2;
  return !(
    a.x + a.w + pad < b.x ||
    b.x + b.w + pad < a.x ||
    a.y + a.h + pad < b.y ||
    b.y + b.h + pad < a.y
  );
}

export function renderChartToCanvas(spec: ChartSpec): RenderOutput {
  const width = 880;
  const height = 540;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");

  if (!ctx) {
    throw new Error("Unable to initialize 2D canvas context for chart rendering.");
  }

  const boundingBoxes: LabelBoundingBox[] = [];
  const parsedPrimitives: ParsedGeometryPrimitive[] = [];

  const bgMap = {
    editorial_report: "#FFFFFF",
    matplotlib_classic: "#FFFFFF",
    plotly_modern: "#FFFFFF",
    scientific_journal: "#FCFCFD",
  };
  const plotBgMap = {
    editorial_report: "#FFFFFF",
    matplotlib_classic: "#FFFFFF",
    plotly_modern: "#F8FAFC",
    scientific_journal: "#FFFFFF",
  };

  ctx.fillStyle = bgMap[spec.stylePreset];
  ctx.fillRect(0, 0, width, height);

  if (spec.stylePreset === "scientific_journal") {
    ctx.strokeStyle = "#E2E8F0";
    ctx.lineWidth = 2;
    ctx.strokeRect(1, 1, width - 2, height - 2);
  }

  // Title & Subtitle
  ctx.fillStyle = "#0F172A";
  ctx.font = `700 20px ${spec.fontFamily}`;
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  ctx.fillText(spec.title, 48, 28);
  const titleMetrics = ctx.measureText(spec.title);
  boundingBoxes.push({
    label: spec.title,
    kind: "title",
    x: 48,
    y: 28,
    w: titleMetrics.width,
    h: 24,
  });

  if (spec.subtitle) {
    ctx.fillStyle = "#64748B";
    ctx.font = `400 13px ${spec.fontFamily}`;
    ctx.fillText(spec.subtitle, 48, 54);
  }

  // Plot margins
  const hasBottomLegend =
    spec.chartType !== "pie" &&
    (spec.legendPosition === "bottom" ||
      (spec.legendPosition === "none" && Boolean(spec.distractors.decoySeries)));
  const margin = {
    top: spec.legendPosition === "top" && spec.chartType !== "pie" ? 104 : 84,
    right: spec.chartType === "pie" ? 260 : 52,
    bottom: (spec.rotateXLabels ? 96 : 74) + (hasBottomLegend ? 24 : 0),
    left: 78,
  };
  const plotW = width - margin.left - margin.right;
  const plotH = height - margin.top - margin.bottom;

  ctx.fillStyle = plotBgMap[spec.stylePreset];
  ctx.fillRect(margin.left, margin.top, plotW, plotH);

  // Optional watermark clutter
  if (spec.distractors.watermarkText) {
    ctx.save();
    ctx.translate(margin.left + plotW / 2, margin.top + plotH / 2);
    ctx.rotate(-Math.PI / 10);
    ctx.fillStyle = "rgba(148, 163, 184, 0.14)";
    ctx.font = `700 44px ${spec.fontFamily}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(spec.distractors.watermarkText, 0, 0);
    ctx.restore();
  }

  // Legend rendering (top or bottom for non-pie charts)
  const shouldDrawLegend =
    spec.chartType !== "pie" &&
    (spec.legendPosition !== "none" || Boolean(spec.distractors.decoySeries));
  if (shouldDrawLegend) {
    const ly = spec.legendPosition === "top" ? 78 : height - 16;
    let lx = 48;
    ctx.font = `500 12px ${spec.fontFamily}`;
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillStyle = spec.colors[0];
    ctx.fillRect(lx, ly - 5, 12, 10);
    ctx.fillStyle = "#334155";
    ctx.fillText(spec.seriesName, lx + 18, ly);
    const primaryW = ctx.measureText(spec.seriesName).width;
    boundingBoxes.push({
      label: spec.seriesName,
      kind: "legend",
      x: lx,
      y: ly - 7,
      w: 18 + primaryW,
      h: 14,
    });
    lx += primaryW + 38;

    if (spec.distractors.decoySeries) {
      ctx.fillStyle = spec.distractors.decoySeries.color;
      ctx.fillRect(lx, ly - 5, 12, 10);
      ctx.fillStyle = "#475569";
      ctx.fillText(spec.distractors.decoySeries.name, lx + 18, ly);
      const decoyW = ctx.measureText(spec.distractors.decoySeries.name).width;
      boundingBoxes.push({
        label: spec.distractors.decoySeries.name,
        kind: "legend",
        x: lx,
        y: ly - 7,
        w: 18 + decoyW,
        h: 14,
      });
    }
  }

  const yRange = Math.max(1, spec.yMax - spec.yMin);
  const valueToY = (val: number) => {
    const ratio = (val - spec.yMin) / yRange;
    return margin.top + plotH - ratio * plotH;
  };

  if (spec.chartType !== "pie") {
    ctx.font = `500 12px "JetBrains Mono", monospace`;
    ctx.textAlign = "right";
    ctx.textBaseline = "middle";

    for (let v = spec.yMin; v <= spec.yMax; v += spec.yStep) {
      const y = valueToY(v);
      if (spec.gridStyle !== "none") {
        ctx.strokeStyle =
          spec.stylePreset === "plotly_modern" ? "#E2E8F0" : "#F1F5F9";
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(margin.left, y);
        ctx.lineTo(margin.left + plotW, y);
        ctx.stroke();
      }
      ctx.fillStyle = "#475569";
      ctx.fillText(`${v}`, margin.left - 10, y);
    }

    ctx.save();
    ctx.translate(22, margin.top + plotH / 2);
    ctx.rotate(-Math.PI / 2);
    ctx.fillStyle = "#334155";
    ctx.font = `600 12px ${spec.fontFamily}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(spec.yAxisLabel, 0, 0);
    ctx.restore();

    ctx.strokeStyle =
      spec.stylePreset === "matplotlib_classic" ? "#0F172A" : "#CBD5E1";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(margin.left, margin.top);
    ctx.lineTo(margin.left, margin.top + plotH);
    ctx.lineTo(margin.left + plotW, margin.top + plotH);
    if (spec.stylePreset === "matplotlib_classic") {
      ctx.lineTo(margin.left + plotW, margin.top);
      ctx.lineTo(margin.left, margin.top);
    }
    ctx.stroke();
  }

  // Draw Bar Chart
  if (spec.chartType === "bar") {
    const n = spec.data.length;
    const slotW = plotW / n;
    const hasDecoy = Boolean(spec.distractors.decoySeries);
    const barW = hasDecoy ? Math.min(34, slotW * 0.34) : Math.min(54, slotW * 0.56);

    spec.data.forEach((d, idx) => {
      const centerX = margin.left + slotW * idx + slotW / 2;
      const yTop = valueToY(d.value);
      const barH = margin.top + plotH - yTop;
      const barX = hasDecoy ? centerX - barW - 2 : centerX - barW / 2;

      ctx.fillStyle = spec.colors[idx % spec.colors.length];
      if (spec.stylePreset === "plotly_modern" && barH >= 4) {
        const r = Math.min(4, barW / 2, barH);
        ctx.beginPath();
        ctx.moveTo(barX, yTop + barH);
        ctx.lineTo(barX, yTop + r);
        ctx.quadraticCurveTo(barX, yTop, barX + r, yTop);
        ctx.lineTo(barX + barW - r, yTop);
        ctx.quadraticCurveTo(barX + barW, yTop, barX + barW, yTop + r);
        ctx.lineTo(barX + barW, yTop + barH);
        ctx.closePath();
        ctx.fill();
      } else {
        ctx.fillRect(barX, yTop, barW, barH);
      }

      const reconstructed =
        ((margin.top + plotH - yTop) / plotH) * (spec.yMax - spec.yMin) + spec.yMin;
      const errPct =
        d.value === 0 ? 0 : (Math.abs(reconstructed - d.value) / d.value) * 100;
      parsedPrimitives.push({
        label: d.label,
        expectedValue: d.value,
        reconstructedValue: Number(reconstructed.toFixed(2)),
        errorPct: Number(errPct.toFixed(3)),
      });

      if (spec.distractors.decoySeries) {
        const decoyVal = spec.distractors.decoySeries.values[idx] ?? 0;
        const decoyY = valueToY(decoyVal);
        const decoyH = margin.top + plotH - decoyY;
        ctx.fillStyle = spec.distractors.decoySeries.color;
        ctx.fillRect(centerX + 2, decoyY, barW, decoyH);
      }

      if (spec.showDataLabels) {
        const labelStr = `${d.value}`;
        ctx.fillStyle = "#0F172A";
        ctx.font = `600 12px "JetBrains Mono", monospace`;
        ctx.textAlign = "center";
        ctx.textBaseline = "bottom";
        const lx = barX + barW / 2;
        const ly = yTop - 5;
        ctx.fillText(labelStr, lx, ly);
        const m = ctx.measureText(labelStr);
        boundingBoxes.push({
          label: labelStr,
          kind: "data_label",
          x: lx - m.width / 2,
          y: ly - 13,
          w: m.width,
          h: 13,
        });
      }

      ctx.save();
      ctx.fillStyle = "#334155";
      ctx.font = `500 12px ${spec.fontFamily}`;
      const xPos = centerX;
      const yPos = margin.top + plotH + 14;
      if (spec.rotateXLabels) {
        ctx.translate(xPos, yPos);
        ctx.rotate(-Math.PI / 6);
        ctx.textAlign = "right";
        ctx.textBaseline = "top";
        ctx.fillText(d.label, 0, 0);
      } else {
        ctx.textAlign = "center";
        ctx.textBaseline = "top";
        ctx.fillText(d.label, xPos, yPos);
      }
      ctx.restore();
    });
  }

  // Draw Line Chart
  if (spec.chartType === "line") {
    const n = spec.data.length;
    const xStep = n > 1 ? plotW / (n - 1 + 0.6) : plotW / 2;
    const xOffset = margin.left + xStep * 0.3;

    if (spec.gridStyle === "both") {
      spec.data.forEach((_, idx) => {
        const px = xOffset + idx * xStep;
        ctx.strokeStyle = "#F1F5F9";
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(px, margin.top);
        ctx.lineTo(px, margin.top + plotH);
        ctx.stroke();
      });
    }

    if (spec.distractors.decoySeries) {
      ctx.save();
      ctx.strokeStyle = spec.distractors.decoySeries.color;
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 4]);
      ctx.beginPath();
      spec.distractors.decoySeries.values.forEach((val, idx) => {
        const px = xOffset + idx * xStep;
        const py = valueToY(val);
        if (idx === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      });
      ctx.stroke();
      ctx.restore();
    }

    ctx.strokeStyle = spec.colors[0];
    ctx.lineWidth = 3;
    ctx.beginPath();
    spec.data.forEach((d, idx) => {
      const px = xOffset + idx * xStep;
      const py = valueToY(d.value);
      if (idx === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    });
    ctx.stroke();

    spec.data.forEach((d, idx) => {
      const px = xOffset + idx * xStep;
      const py = valueToY(d.value);

      ctx.fillStyle = "#FFFFFF";
      ctx.beginPath();
      ctx.arc(px, py, 5.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = spec.colors[0];
      ctx.lineWidth = 2.5;
      ctx.stroke();

      const reconstructed =
        ((margin.top + plotH - py) / plotH) * (spec.yMax - spec.yMin) + spec.yMin;
      const errPct =
        d.value === 0 ? 0 : (Math.abs(reconstructed - d.value) / d.value) * 100;
      parsedPrimitives.push({
        label: d.label,
        expectedValue: d.value,
        reconstructedValue: Number(reconstructed.toFixed(2)),
        errorPct: Number(errPct.toFixed(3)),
      });

      if (spec.showDataLabels) {
        const labelStr = `${d.value}`;
        ctx.fillStyle = "#0F172A";
        ctx.font = `600 12px "JetBrains Mono", monospace`;
        ctx.textAlign = "center";
        ctx.textBaseline = "bottom";
        ctx.fillText(labelStr, px, py - 10);
        const m = ctx.measureText(labelStr);
        boundingBoxes.push({
          label: labelStr,
          kind: "data_label",
          x: px - m.width / 2,
          y: py - 24,
          w: m.width,
          h: 13,
        });
      }

      ctx.save();
      ctx.fillStyle = "#334155";
      ctx.font = `500 12px ${spec.fontFamily}`;
      const yPos = margin.top + plotH + 14;
      if (spec.rotateXLabels) {
        ctx.translate(px, yPos);
        ctx.rotate(-Math.PI / 6);
        ctx.textAlign = "right";
        ctx.textBaseline = "top";
        ctx.fillText(d.label, 0, 0);
      } else {
        ctx.textAlign = "center";
        ctx.textBaseline = "top";
        ctx.fillText(d.label, px, yPos);
      }
      ctx.restore();
    });
  }

  // Draw Scatter Chart
  if (spec.chartType === "scatter") {
    const xVals = spec.data.map((d, i) => d.xValue ?? (i + 1) * 15);
    const xMax = Math.ceil((Math.max(...xVals) + 30) / 20) * 20;

    ctx.font = `500 11px "JetBrains Mono", monospace`;
    ctx.textAlign = "center";
    ctx.textBaseline = "top";
    for (let xv = 0; xv <= xMax; xv += 20) {
      const px = margin.left + (xv / xMax) * plotW;
      ctx.strokeStyle = "#F1F5F9";
      ctx.beginPath();
      ctx.moveTo(px, margin.top);
      ctx.lineTo(px, margin.top + plotH);
      ctx.stroke();
      ctx.fillStyle = "#475569";
      ctx.fillText(`${xv}`, px, margin.top + plotH + 8);
    }

    spec.data.forEach((d, idx) => {
      const xv = d.xValue ?? (idx + 1) * 15;
      const px = margin.left + (xv / xMax) * plotW;
      const py = valueToY(d.value);

      ctx.fillStyle = spec.colors[idx % spec.colors.length];
      ctx.beginPath();
      ctx.arc(px, py, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#FFFFFF";
      ctx.lineWidth = 2;
      ctx.stroke();

      const reconstructed =
        ((margin.top + plotH - py) / plotH) * (spec.yMax - spec.yMin) + spec.yMin;
      const errPct =
        d.value === 0 ? 0 : (Math.abs(reconstructed - d.value) / d.value) * 100;
      parsedPrimitives.push({
        label: d.label,
        expectedValue: d.value,
        reconstructedValue: Number(reconstructed.toFixed(2)),
        errorPct: Number(errPct.toFixed(3)),
      });

      const labelStr = spec.showDataLabels ? `${d.label} (${d.value})` : d.label;
      ctx.fillStyle = "#0F172A";
      ctx.font = `500 11px ${spec.fontFamily}`;
      const m = ctx.measureText(labelStr);
      const placeLeft = px + 11 + m.width > margin.left + plotW - 6;

      ctx.textAlign = placeLeft ? "right" : "left";
      ctx.textBaseline = "middle";
      const labelX = placeLeft ? px - 11 : px + 11;
      ctx.fillText(labelStr, labelX, py);
      boundingBoxes.push({
        label: labelStr,
        kind: "data_label",
        x: placeLeft ? labelX - m.width : labelX,
        y: py - 7,
        w: m.width,
        h: 14,
      });
    });
  }

  // Draw Pie Chart
  if (spec.chartType === "pie") {
    const cx = margin.left + plotW * 0.45;
    const cy = margin.top + plotH * 0.52;
    const radius = Math.min(plotW * 0.4, plotH * 0.44);
    const total = spec.data.reduce((acc, d) => acc + d.value, 0);
    let currentAngle = -Math.PI / 2;

    spec.data.forEach((d, idx) => {
      const sliceAngle = (d.value / total) * Math.PI * 2;
      const midAngle = currentAngle + sliceAngle / 2;

      ctx.fillStyle = spec.colors[idx % spec.colors.length];
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.arc(cx, cy, radius, currentAngle, currentAngle + sliceAngle);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = "#FFFFFF";
      ctx.lineWidth = 2;
      ctx.stroke();

      const reconstructed = (sliceAngle / (Math.PI * 2)) * total;
      const errPct =
        d.value === 0 ? 0 : (Math.abs(reconstructed - d.value) / d.value) * 100;
      parsedPrimitives.push({
        label: d.label,
        expectedValue: d.value,
        reconstructedValue: Number(reconstructed.toFixed(2)),
        errorPct: Number(errPct.toFixed(3)),
      });

      if (spec.showDataLabels) {
        const labelR = radius * 0.66;
        const lx = cx + Math.cos(midAngle) * labelR;
        const ly = cy + Math.sin(midAngle) * labelR;
        const pctStr = `${d.value}%`;
        ctx.fillStyle = "#FFFFFF";
        ctx.font = `700 13px "JetBrains Mono", monospace`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(pctStr, lx, ly);
        const m = ctx.measureText(pctStr);
        boundingBoxes.push({
          label: pctStr,
          kind: "data_label",
          x: lx - m.width / 2,
          y: ly - 7,
          w: m.width,
          h: 14,
        });
      }

      currentAngle += sliceAngle;
    });

    const legX = cx + radius + 44;
    let legY = cy - (spec.data.length * 28) / 2;
    spec.data.forEach((d, idx) => {
      ctx.fillStyle = spec.colors[idx % spec.colors.length];
      ctx.fillRect(legX, legY, 14, 14);
      ctx.fillStyle = "#1E293B";
      ctx.font = `500 13px ${spec.fontFamily}`;
      ctx.textAlign = "left";
      ctx.textBaseline = "top";
      const legText = spec.showDataLabels ? `${d.label} (${d.value}%)` : d.label;
      ctx.fillText(legText, legX + 22, legY);
      const m = ctx.measureText(legText);
      boundingBoxes.push({
        label: legText,
        kind: "legend",
        x: legX,
        y: legY,
        w: 22 + m.width,
        h: 16,
      });
      legY += 28;
    });
  }

  // Threshold benchmark line (non-pie)
  if (spec.distractors.thresholdLine && spec.chartType !== "pie") {
    const ty = valueToY(spec.distractors.thresholdLine.value);
    ctx.save();
    ctx.strokeStyle = "#EA580C";
    ctx.lineWidth = 1.75;
    ctx.setLineDash([7, 5]);
    ctx.beginPath();
    ctx.moveTo(margin.left, ty);
    ctx.lineTo(margin.left + plotW, ty);
    ctx.stroke();
    ctx.restore();

    const tLabel = spec.distractors.thresholdLine.label;
    ctx.fillStyle = "#C2410C";
    ctx.font = `600 11px ${spec.fontFamily}`;
    ctx.textAlign = "right";
    ctx.textBaseline = "bottom";
    const tm = ctx.measureText(tLabel);
    const tx = margin.left + plotW - 6;
    const tyLabel = ty - 4;
    ctx.fillText(tLabel, tx, tyLabel);
    boundingBoxes.push({
      label: tLabel,
      kind: "annotation",
      x: tx - tm.width,
      y: tyLabel - 12,
      w: tm.width,
      h: 12,
    });
  }

  // Callout annotation placed cleanly in top-right header bar so it never occludes bars/labels
  if (spec.distractors.calloutText && spec.chartType !== "pie") {
    const text = spec.distractors.calloutText;
    ctx.font = `500 11px ${spec.fontFamily}`;
    const tw = ctx.measureText(text).width + 16;
    const bx = width - margin.right - tw;
    const by = 26;
    ctx.fillStyle = "rgba(255, 247, 237, 0.95)";
    ctx.strokeStyle = "#FDBA74";
    ctx.lineWidth = 1;
    ctx.fillRect(bx, by, tw, 22);
    ctx.strokeRect(bx, by, tw, 22);
    ctx.fillStyle = "#9A3412";
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillText(text, bx + 8, by + 11);
    boundingBoxes.push({
      label: text,
      kind: "annotation",
      x: bx,
      y: by,
      w: tw,
      h: 22,
    });
  }

  // X-axis title at bottom
  if (spec.chartType !== "pie") {
    ctx.fillStyle = "#64748B";
    ctx.font = `600 12px ${spec.fontFamily}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "bottom";
    ctx.fillText(
      spec.xAxisLabel,
      margin.left + plotW / 2,
      hasBottomLegend ? height - 34 : height - 14
    );
  }

  let labelOverlapCount = 0;
  let outOfBoundsCount = 0;

  for (let i = 0; i < boundingBoxes.length; i++) {
    const box = boundingBoxes[i];
    if (box.x < 0 || box.y < 0 || box.x + box.w > width || box.y + box.h > height) {
      outOfBoundsCount++;
    }
    for (let j = i + 1; j < boundingBoxes.length; j++) {
      if (boxesOverlap(box, boundingBoxes[j])) {
        labelOverlapCount++;
      }
    }
  }

  const maxGeometryErrorPct =
    parsedPrimitives.length > 0
      ? Math.max(...parsedPrimitives.map((p) => p.errorPct))
      : 0;

  return {
    imageDataUrl: canvas.toDataURL("image/png"),
    geometry: {
      width,
      height,
      boundingBoxes,
      parsedPrimitives,
      maxGeometryErrorPct,
      labelOverlapCount,
      outOfBoundsCount,
    },
  };
}
