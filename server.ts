import express from "express";
import type { NextFunction, Request, Response } from "express";
import http from "http";
import dotenv from "dotenv";
import path from "path";
import { fileURLToPath } from "url";
import { GoogleGenAI, ThinkingLevel, Type } from "@google/genai";

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const isProd = process.env.NODE_ENV === "production";
const PORT = isProd ? Number(process.env.PORT || 3000) : 3000;

const ALLOWED_GEMINI_MODELS = new Set([
  "gemini-4-hydrogen",
  "gemini-3.1-flash-lite",
]);

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === "MY_GEMINI_API_KEY") {
    throw new Error("GEMINI_API_KEY is not configured in the server environment.");
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build",
      },
    },
  });
}

function extractReadableApiError(err: unknown): { status: number; message: string } {
  const errorObj = err as { status?: number; message?: string };
  let status = typeof errorObj?.status === "number" ? errorObj.status : 500;
  let message =
    errorObj?.message || "Failed to evaluate task against Gemini multimodal API.";

  // Unwrap nested JSON error payloads returned by @google/genai
  if (message.trim().startsWith("{")) {
    try {
      const parsed = JSON.parse(message) as {
        error?: { code?: number; message?: string; status?: string };
      };
      if (parsed?.error?.message) {
        message = parsed.error.message;
      }
      if (typeof parsed?.error?.code === "number") {
        status = parsed.error.code;
      }
    } catch {
      // Keep original string if not valid JSON
    }
  }

  if (status === 401 || status === 403 || message.includes("API_KEY_INVALID")) {
    message = `${message} (Verify GEMINI_API_KEY in Settings > Secrets.)`;
  }

  return { status, message };
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function withTimeout<T>(promise: Promise<T>, timeoutMs: number, label: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      const timeoutErr = new Error(`${label} timed out after ${Math.round(timeoutMs / 1000)}s.`) as Error & {
        status?: number;
      };
      timeoutErr.status = 504;
      reject(timeoutErr);
    }, timeoutMs);

    promise.then(
      (val) => {
        clearTimeout(timer);
        resolve(val);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      }
    );
  });
}

function stripJsonCodeFence(raw: string): string {
  const trimmed = raw.trim();
  const match = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  return match ? match[1].trim() : trimmed;
}

async function generateWithRetry(
  ai: GoogleGenAI,
  targetModel: string,
  imageBase64: string,
  question: string,
  expectedFormat?: string
) {
  const base64Data = imageBase64.replace(/^data:image\/\w+;base64,/, "");
  const imagePart = {
    inlineData: {
      mimeType: "image/png",
      data: base64Data,
    },
  };
  const textPart = {
    text: `Analyze the chart image carefully and answer the question using only visible evidence from the chart.\n\nQuestion: ${question}\nExpected format hint: ${expectedFormat || "concise direct answer (single number, category name, or short phrase)"}\n\nRespond as JSON with "answer" (concise final answer only) and "reasoning" (brief 1-sentence visual reading note).`,
  };

  const maxAttempts = 3;
  let lastErr: unknown;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await withTimeout(
        ai.models.generateContent({
          model: targetModel,
          contents: { parts: [imagePart, textPart] },
          config: {
            systemInstruction:
              "You are a precision chart-reading evaluator. Read axes, legends, data labels, and trends carefully without guessing. Return valid JSON matching the requested schema.",
            responseMimeType: "application/json",
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                answer: {
                  type: Type.STRING,
                  description: "Concise final answer without extra prose.",
                },
                reasoning: {
                  type: Type.STRING,
                  description: "Short visual evidence note describing what was read from the chart.",
                },
              },
              required: ["answer", "reasoning"],
            },
            ...(targetModel === "gemini-4-hydrogen"
              ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } }
              : {}),
          },
        }),
        45000,
        `Gemini evaluation (${targetModel})`
      );
    } catch (err) {
      lastErr = err;
      const { status } = extractReadableApiError(err);
      const isTransient = status === 429 || status === 503 || status === 500 || status === 504;
      if (!isTransient || attempt === maxAttempts) {
        throw err;
      }
      await sleep(500 * Math.pow(2, attempt - 1));
    }
  }

  throw lastErr;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: "15mb" }));

  app.use((err: unknown, _req: Request, res: Response, next: NextFunction) => {
    if (err instanceof SyntaxError && "body" in err) {
      return res.status(400).json({ error: "Invalid JSON request body." });
    }
    return next(err);
  });

  app.get("/api/health", (_req, res) => {
    const hasKey = Boolean(
      process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== "MY_GEMINI_API_KEY"
    );
    res.json({
      ok: true,
      geminiConfigured: hasKey,
      supportedModels: Array.from(ALLOWED_GEMINI_MODELS),
    });
  });

  app.post("/api/evaluate", async (req, res) => {
    const { imageBase64, question, modelId, expectedFormat } = req.body ?? {};

    if (typeof imageBase64 !== "string" || !imageBase64) {
      return res.status(400).json({ error: "Missing required imageBase64 payload." });
    }
    if (typeof question !== "string" || !question.trim()) {
      return res.status(400).json({ error: "Missing required question string." });
    }
    const targetModel =
      typeof modelId === "string" && ALLOWED_GEMINI_MODELS.has(modelId)
        ? modelId
        : "gemini-4-hydrogen";

    try {
      const ai = getGeminiClient();
      const startedAt = Date.now();
      const response = await generateWithRetry(
        ai,
        targetModel,
        imageBase64,
        question,
        typeof expectedFormat === "string" ? expectedFormat : undefined
      );

      const latencyMs = Date.now() - startedAt;
      const rawText = stripJsonCodeFence(response.text ?? "{}");

      let parsed: { answer?: string; reasoning?: string } = {};
      try {
        parsed = JSON.parse(rawText);
      } catch {
        parsed = { answer: rawText, reasoning: "Unstructured response" };
      }

      return res.json({
        modelId: targetModel,
        answer: String(parsed.answer ?? "").trim(),
        reasoning: String(parsed.reasoning ?? "").trim(),
        latencyMs,
      });
    } catch (err: unknown) {
      const { status, message } = extractReadableApiError(err);
      return res.status(status).json({
        error: message,
        status,
      });
    }
  });

  const httpServer = http.createServer(app);

  if (isProd) {
    const distPath = path.resolve(__dirname, "dist");
    app.use(express.static(distPath));
    app.get("*", (_req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  } else {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        allowedHosts: true,
        hmr: false,
        ws: { server: httpServer },
        watch: null,
      },
      appType: "spa",
    });
    app.use(vite.middlewares);
  }

  httpServer.listen(PORT, "0.0.0.0", () => {
    console.log(`Visual Task Factory server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
