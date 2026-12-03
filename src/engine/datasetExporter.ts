import JSZip from "jszip";
import { VisualTask } from "../types/factory";

export function buildTasksJsonl(tasks: VisualTask[]): string {
  return tasks
    .map((task) =>
      JSON.stringify({
        id: task.id,
        image_path: task.imagePath,
        question: task.question,
        reference_answer: task.referenceAnswer,
        numeric_answer: task.numericAnswer,
        skill_tags: task.skillTags,
        primary_skill: task.primarySkill,
        difficulty: task.difficulty,
        clutter_level: task.clutterLevel,
        spec: task.spec,
        verification_status: task.verificationStatus,
        verification_checks: task.verificationChecks,
        human_review_note: task.humanReviewNote ?? null,
      })
    )
    .join("\n");
}

function dataUrlToBase64(dataUrl: string): string {
  return dataUrl.replace(/^data:image\/\w+;base64,/, "");
}

export async function exportDatasetZip(tasks: VisualTask[]): Promise<Blob> {
  const zip = new JSZip();
  const imagesFolder = zip.folder("images");

  if (imagesFolder) {
    for (const task of tasks) {
      const fileName = task.imagePath.replace(/^images\//, "");
      imagesFolder.file(fileName, dataUrlToBase64(task.imageDataUrl), {
        base64: true,
      });
    }
  }

  zip.file("tasks.jsonl", buildTasksJsonl(tasks));

  const readmeSummary = `# Visual Task Factory Export

- Total Tasks: ${tasks.length}
- Verified / Human Approved: ${tasks.filter((t) => t.verificationStatus !== "rejected").length}
- Chart Types: ${Array.from(new Set(tasks.map((t) => t.spec.chartType))).join(", ")}
- Format: images/*.png + tasks.jsonl
`;
  zip.file("README_EXPORT.md", readmeSummary);

  return zip.generateAsync({ type: "blob" });
}

export function triggerFileDownload(blobOrText: Blob | string, filename: string, mime = "text/plain") {
  const blob =
    typeof blobOrText === "string"
      ? new Blob([blobOrText], { type: mime })
      : blobOrText;
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
