const AI_REQUEST_TIMEOUT_MS = 25_000;
const DEFAULT_MAX_JSON_RETRIES = 2;

export interface AiClientConfig {
  baseUrl: string;
  apiKey: string;
  model: string;
  fallbackModel?: string;
}

export interface ChatMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

export type JsonValidationResult<T> =
  | { ok: true; data: T }
  | { ok: false; error: string };

export interface StructuredJsonResponse<T> {
  data: T;
  modelUsed: string;
  attempts: number;
}

interface OpenAiChatCompletionResponse {
  choices?: Array<{
    message?: {
      content?: string | null;
    };
  }>;
  error?: {
    message?: string;
  };
}

function getAiClientConfig(): AiClientConfig {
  const baseUrl = process.env.AI_BASE_URL?.trim().replace(/\/+$/, "");
  const apiKey = process.env.AI_API_KEY?.trim();
  const model = process.env.AI_MODEL?.trim();
  const fallbackModel = process.env.AI_FALLBACK_MODEL?.trim() || undefined;

  if (!baseUrl || !apiKey || !model) {
    throw new Error(
      "Konfigurasi LLM belum lengkap. Pastikan AI_BASE_URL, AI_API_KEY, dan AI_MODEL sudah diatur.",
    );
  }

  return { baseUrl, apiKey, model, fallbackModel };
}

function extractJsonText(rawContent: string): string {
  const trimmed = rawContent.trim();
  const fencedMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fencedMatch?.[1]) {
    return fencedMatch[1].trim();
  }

  const firstBrace = trimmed.indexOf("{");
  const lastBrace = trimmed.lastIndexOf("}");
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    return trimmed.slice(firstBrace, lastBrace + 1);
  }

  return trimmed;
}

async function callChatCompletion(
  config: AiClientConfig,
  model: string,
  messages: ChatMessage[],
): Promise<string> {
  const endpoint = `${config.baseUrl}/chat/completions`;
  const response = await fetch(endpoint, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${config.apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model,
      messages,
      temperature: 0.2,
      response_format: { type: "json_object" },
    }),
    signal: AbortSignal.timeout(AI_REQUEST_TIMEOUT_MS),
  });

  if (!response.ok) {
    const errorBody = await response.text().catch(() => "");
    throw new Error(
      `Permintaan LLM (${model}) gagal dengan status HTTP ${response.status}: ${errorBody.slice(0, 240)}`,
    );
  }

  const payload = (await response.json()) as OpenAiChatCompletionResponse;
  const content = payload.choices?.[0]?.message?.content;

  if (!content || typeof content !== "string") {
    throw new Error(`Respons LLM (${model}) tidak menyertakan konten teks.`);
  }

  return content;
}

async function requestCompletionWithFallback(
  config: AiClientConfig,
  messages: ChatMessage[],
): Promise<{ content: string; modelUsed: string }> {
  try {
    const content = await callChatCompletion(config, config.model, messages);
    return { content, modelUsed: config.model };
  } catch (primaryError) {
    if (!config.fallbackModel || config.fallbackModel === config.model) {
      throw primaryError;
    }

    try {
      const content = await callChatCompletion(config, config.fallbackModel, messages);
      return { content, modelUsed: config.fallbackModel };
    } catch (fallbackError) {
      const primaryMsg = primaryError instanceof Error ? primaryError.message : String(primaryError);
      const fallbackMsg =
        fallbackError instanceof Error ? fallbackError.message : String(fallbackError);
      throw new Error(
        `Model utama dan fallback gagal. Utama (${config.model}): ${primaryMsg} | Fallback (${config.fallbackModel}): ${fallbackMsg}`,
      );
    }
  }
}

export async function requestStructuredJson<T>(options: {
  systemInstruction: string;
  userInput: string;
  validate: (parsed: unknown) => JsonValidationResult<T>;
  maxRetries?: number;
}): Promise<StructuredJsonResponse<T>> {
  const config = getAiClientConfig();
  const maxRetries = options.maxRetries ?? DEFAULT_MAX_JSON_RETRIES;

  const messages: ChatMessage[] = [
    { role: "system", content: options.systemInstruction },
    { role: "user", content: options.userInput },
  ];

  let lastError = "Output JSON tidak valid.";
  let lastModelUsed = config.model;

  for (let attempt = 1; attempt <= maxRetries + 1; attempt += 1) {
    const { content, modelUsed } = await requestCompletionWithFallback(config, messages);
    lastModelUsed = modelUsed;

    let parsed: unknown;
    try {
      parsed = JSON.parse(extractJsonText(content));
    } catch (parseErr) {
      const detail = parseErr instanceof Error ? parseErr.message : "Format JSON rusak.";
      lastError = `Gagal mengurai JSON: ${detail}`;
      messages.push({ role: "assistant", content });
      messages.push({
        role: "user",
        content: `Respons sebelumnya bukan JSON yang valid (${lastError}). Kembalikan HANYA satu objek JSON valid sesuai skema tanpa teks tambahan.`,
      });
      continue;
    }

    const validation = options.validate(parsed);
    if (validation.ok) {
      return {
        data: validation.data,
        modelUsed: lastModelUsed,
        attempts: attempt,
      };
    }

    lastError = validation.error;
    messages.push({ role: "assistant", content });
    messages.push({
      role: "user",
      content: `Skema JSON sebelumnya belum memenuhi validasi: ${lastError}. Perbaiki dan kembalikan HANYA satu objek JSON lengkap yang valid.`,
    });
  }

  throw new Error(
    `LLM gagal menghasilkan JSON sesuai skema setelah ${maxRetries + 1} percobaan: ${lastError}`,
  );
}
