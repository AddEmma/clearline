import { GoogleGenAI } from "@google/genai";

export type LlmProviderId =
  | "gemini"
  | "neon"
  | "openrouter"
  | "openai"
  | "local_fallback";

export interface LlmProviderInfo {
  configured: boolean;
  provider: LlmProviderId;
  label: string;
  model: string;
}

export interface LlmMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

export class LlmError extends Error {
  code: string;
  retryable: boolean;
  httpStatus: number;

  constructor(
    code: string,
    message: string,
    retryable: boolean,
    httpStatus = 502
  ) {
    super(message);
    this.name = "LlmError";
    this.code = code;
    this.retryable = retryable;
    this.httpStatus = httpStatus;
  }
}

interface ResolvedProviderConfig {
  provider: Exclude<LlmProviderId, "local_fallback">;
  label: string;
  url: string;
  apiKey: string;
  model: string;
  extraHeaders?: Record<string, string>;
}

const MAX_ATTEMPTS = 3;
export const DEFAULT_GEMINI_MODEL = "gemini-3.5-flash-lite";
export const GEMINI_FALLBACK_MODELS = [
  "gemini-3.1-flash-lite",
  "gemini-3.8-flash",
] as const;

const GEMINI_COOLDOWN_MS = 60_000;
const geminiModelCooldownUntil = new Map<string, number>();

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function buildProviderConfig(
  id: Exclude<LlmProviderId, "local_fallback">
): ResolvedProviderConfig | null {
  if (id === "gemini") {
    const apiKey = process.env.GEMINI_API_KEY?.trim();
    if (!apiKey) return null;
    return {
      provider: "gemini",
      label: "Google Gemini",
      url: "https://generativelanguage.googleapis.com",
      apiKey,
      model:
        process.env.GEMINI_MODEL?.trim() ||
        process.env.AI_MODEL?.trim() ||
        DEFAULT_GEMINI_MODEL,
    };
  }

  if (id === "neon") {
    const apiKey = process.env.NEON_AI_GATEWAY_TOKEN?.trim();
    const baseUrl = process.env.NEON_AI_GATEWAY_BASE_URL?.trim().replace(
      /\/+$/,
      ""
    );
    if (!apiKey || !baseUrl) return null;
    return {
      provider: "neon",
      label: "Neon AI Gateway",
      url: `${baseUrl}/v1/chat/completions`,
      apiKey,
      model:
        process.env.NEON_AI_GATEWAY_MODEL?.trim() ||
        process.env.AI_MODEL?.trim() ||
        "databricks-claude-sonnet-4",
    };
  }

  if (id === "openrouter") {
    const apiKey = process.env.OPENROUTER_API_KEY?.trim();
    if (!apiKey) return null;
    return {
      provider: "openrouter",
      label: "OpenRouter",
      url: "https://openrouter.ai/api/v1/chat/completions",
      apiKey,
      model:
        process.env.OPENROUTER_MODEL?.trim() ||
        process.env.AI_MODEL?.trim() ||
        "openrouter/auto",
      extraHeaders: {
        "HTTP-Referer":
          process.env.NEXT_PUBLIC_APP_URL?.trim() || "http://localhost:3000",
        "X-Title": "Vitara Request Tracker",
      },
    };
  }

  if (id === "openai") {
    const apiKey = process.env.OPENAI_API_KEY?.trim();
    if (!apiKey) return null;
    return {
      provider: "openai",
      label: "OpenAI",
      url: "https://api.openai.com/v1/chat/completions",
      apiKey,
      model:
        process.env.OPENAI_MODEL?.trim() ||
        process.env.AI_MODEL?.trim() ||
        "gpt-4o-mini",
    };
  }

  return null;
}

export function resolveLlmProvider(): ResolvedProviderConfig | null {
  const requested = process.env.AI_PROVIDER?.trim().toLowerCase() || "auto";
  const order: Array<Exclude<LlmProviderId, "local_fallback">> =
    requested === "gemini" ||
    requested === "neon" ||
    requested === "openrouter" ||
    requested === "openai"
      ? [requested]
      : ["gemini", "neon", "openrouter", "openai"];

  for (const id of order) {
    const cfg = buildProviderConfig(id);
    if (cfg) return cfg;
  }
  return null;
}

export function isLlmConfigured(): boolean {
  return resolveLlmProvider() !== null;
}

export function getLlmProviderInfo(): LlmProviderInfo {
  const cfg = resolveLlmProvider();
  if (!cfg) {
    return {
      configured: false,
      provider: "local_fallback",
      label: "Offline fallback",
      model: "Smart Local Assistant",
    };
  }
  return {
    configured: true,
    provider: cfg.provider,
    label: cfg.label,
    model: cfg.model,
  };
}

async function callGeminiInteractions(
  cfg: ResolvedProviderConfig,
  messages: LlmMessage[],
  options?: {
    maxTokens?: number;
    responseFormatJson?: boolean;
  }
): Promise<{
  content: string;
  finishReason: string;
  model: string;
  provider: "gemini";
}> {
  const client = new GoogleGenAI({ apiKey: cfg.apiKey });
  const systemInstruction = messages
    .filter((m) => m.role === "system")
    .map((m) => m.content.trim())
    .filter(Boolean)
    .join("\n\n");

  const steps = messages
    .filter((m) => m.role !== "system" && m.content.trim().length > 0)
    .map((m) =>
      m.role === "assistant"
        ? {
            type: "model_output" as const,
            content: [{ type: "text" as const, text: m.content }],
          }
        : {
            type: "user_input" as const,
            content: [{ type: "text" as const, text: m.content }],
          }
    );

  const maxTokens = options?.maxTokens ?? 1000;
  const now = Date.now();
  const baseModels = Array.from(
    new Set([cfg.model, ...GEMINI_FALLBACK_MODELS].filter(Boolean))
  );
  const readyModels = baseModels.filter(
    (m) => (geminiModelCooldownUntil.get(m) ?? 0) <= now
  );
  const cooledModels = baseModels.filter(
    (m) => (geminiModelCooldownUntil.get(m) ?? 0) > now
  );
  const modelsToTry = [...readyModels, ...cooledModels];
  let lastError: LlmError | null = null;

  for (const model of modelsToTry) {
    let useThinkingLevel = true;
    let useResponseFormatJson = Boolean(options?.responseFormatJson);

    for (let compatRetry = 0; compatRetry <= 1; compatRetry++) {
      const thinkingLevel: "minimal" | "low" = model.includes("flash-lite")
        ? "minimal"
        : "low";

      try {
        const generationConfig: {
          max_output_tokens: number;
          thinking_level?: "minimal" | "low";
        } = {
          max_output_tokens: maxTokens,
          ...(useThinkingLevel ? { thinking_level: thinkingLevel } : {}),
        };

        const interaction = await client.interactions.create(
          {
            model,
            system_instruction: systemInstruction || undefined,
            input: steps,
            generation_config: generationConfig,
            response_format: useResponseFormatJson
              ? { type: "text", mime_type: "application/json" }
              : undefined,
            store: false,
          },
          {
            timeout_ms: 7000,
            retries: { strategy: "none" },
          }
        );

        const content = interaction.output_text?.trim() ?? "";
        if (!content) {
          console.error(`[llm:gemini] model ${model} returned an empty reply.`);
          lastError = new LlmError(
            "AI_EMPTY",
            `${cfg.label} returned an empty reply. Please retry.`,
            true,
            502
          );
          break;
        }

        geminiModelCooldownUntil.delete(model);
        return {
          content,
          finishReason:
            interaction.status === "completed"
              ? "stop"
              : String(interaction.status ?? ""),
          model: interaction.model || model,
          provider: "gemini",
        };
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        const status =
          typeof (err as { status?: unknown })?.status === "number"
            ? (err as { status: number }).status
            : typeof (err as { statusCode?: unknown })?.statusCode === "number"
              ? (err as { statusCode: number }).statusCode
              : 0;

        console.error(
          `[llm:gemini] model ${model} failed (status ${status}): ${msg.slice(0, 220)}`
        );

        if (
          status === 401 ||
          status === 403 ||
          /API_KEY_INVALID|invalid api key|permission denied/i.test(msg)
        ) {
          throw new LlmError(
            "AI_AUTH",
            `${cfg.label} rejected GEMINI_API_KEY. Check your server environment variables.`,
            false,
            502
          );
        }

        // If a model rejects thinking_level or response_format with HTTP 400, retry once without it
        if (status === 400 && compatRetry === 0) {
          let stripped = false;
          if (useThinkingLevel && /thinking/i.test(msg)) {
            useThinkingLevel = false;
            stripped = true;
          }
          if (
            useResponseFormatJson &&
            /response_format|mime_type|json/i.test(msg)
          ) {
            useResponseFormatJson = false;
            stripped = true;
          }
          if (stripped) {
            continue;
          }
        }

        if (
          status === 429 ||
          status >= 500 ||
          status === 0 ||
          status === 404 ||
          /timeout|abort|fetch|network|rate|quota|exhausted|unavailable|high demand|not found/i.test(
            msg
          )
        ) {
          if (status !== 404) {
            geminiModelCooldownUntil.set(model, Date.now() + GEMINI_COOLDOWN_MS);
          }
          lastError = new LlmError(
            status === 429 || /rate|quota|exhausted/i.test(msg)
              ? "AI_RATE_LIMIT"
              : "AI_UNAVAILABLE",
            status === 429 || /rate|quota|exhausted/i.test(msg)
              ? `${cfg.label} is busy right now. Please retry in a moment.`
              : `${cfg.label} is temporarily unavailable. Please retry.`,
            true,
            status === 429 ? 429 : 502
          );
          break;
        }

        throw new LlmError(
          "AI_REQUEST_REJECTED",
          `${cfg.label} rejected the request (${msg.slice(0, 140)}). Please retry.`,
          true,
          502
        );
      }
    }
  }

  throw (
    lastError ||
    new LlmError(
      "AI_UNAVAILABLE",
      `${cfg.label} is unavailable. Please retry.`,
      true,
      502
    )
  );
}

export async function callLlmChat(
  messages: LlmMessage[],
  options?: {
    maxTokens?: number;
    temperature?: number;
    responseFormatJson?: boolean;
  }
): Promise<{
  content: string;
  finishReason: string;
  model: string;
  provider: Exclude<LlmProviderId, "local_fallback">;
}> {
  const cfg = resolveLlmProvider();
  if (!cfg) {
    throw new LlmError(
      "CONFIG_MISSING_KEY",
      "No AI provider is configured. Set GEMINI_API_KEY, NEON_AI_GATEWAY_TOKEN + NEON_AI_GATEWAY_BASE_URL, OPENROUTER_API_KEY, or OPENAI_API_KEY.",
      false,
      400
    );
  }

  if (cfg.provider === "gemini") {
    return callGeminiInteractions(cfg, messages, options);
  }

  const maxTokens = options?.maxTokens ?? 1000;
  const temperature = options?.temperature ?? 0.35;
  let lastError: LlmError | null = null;

  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    if (attempt > 1) {
      await sleep(900 * Math.pow(2, attempt - 2));
    }

    let response: Response;
    try {
      const payload: Record<string, unknown> = {
        model: cfg.model,
        messages,
        max_tokens: maxTokens,
        temperature,
      };
      if (options?.responseFormatJson) {
        payload.response_format = { type: "json_object" };
      }

      response = await fetch(cfg.url, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${cfg.apiKey}`,
          "Content-Type": "application/json",
          ...(cfg.extraHeaders ?? {}),
        },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(28000),
      });
    } catch {
      console.warn(`[llm:${cfg.provider}] network error (attempt ${attempt})`);
      lastError = new LlmError(
        "AI_UNAVAILABLE",
        `Could not reach ${cfg.label}. Please retry.`,
        true,
        502
      );
      continue;
    }

    const status = response.status;
    const body = await response.text();

    if (status === 200) {
      let data: {
        error?: { code?: string; message?: string };
        model?: string;
        choices?: Array<{
          finish_reason?: string;
          message?: { content?: string };
        }>;
      };
      try {
        data = JSON.parse(body);
      } catch {
        lastError = new LlmError(
          "AI_BAD_RESPONSE",
          `${cfg.label} sent an unreadable response. Please retry.`,
          true,
          502
        );
        continue;
      }

      if (data.error) {
        console.error(
          `[llm:${cfg.provider}] error in 200 body:`,
          data.error.code || "",
          data.error.message || ""
        );
        lastError = new LlmError(
          "AI_UNAVAILABLE",
          `${cfg.label} reported an error. Please retry.`,
          true,
          502
        );
        continue;
      }

      const choice = data.choices?.[0];
      const content = choice?.message?.content;
      if (!content || typeof content !== "string" || !content.trim()) {
        lastError = new LlmError(
          "AI_EMPTY",
          `${cfg.label} returned an empty reply. Please retry.`,
          true,
          502
        );
        continue;
      }

      return {
        content: content.trim(),
        finishReason: choice?.finish_reason || "",
        model: data.model || cfg.model,
        provider: cfg.provider,
      };
    }

    // Some models reject response_format: json_object — retry once without it
    if (
      status === 400 &&
      options?.responseFormatJson &&
      /response_format|json_object/i.test(body)
    ) {
      return callLlmChat(messages, {
        ...options,
        responseFormatJson: false,
      });
    }

    console.error(
      `[llm:${cfg.provider}] HTTP ${status}: ${body.slice(0, 260)}`
    );
    if (status === 429 || status >= 500) {
      lastError = new LlmError(
        status === 429 ? "AI_RATE_LIMIT" : "AI_UNAVAILABLE",
        status === 429
          ? `${cfg.label} is busy right now. Please retry in a moment.`
          : `${cfg.label} is temporarily unavailable. Please retry.`,
        true,
        status === 429 ? 429 : 502
      );
      continue;
    }
    if (status === 401 || status === 403) {
      throw new LlmError(
        "AI_AUTH",
        `${cfg.label} rejected the API credentials. Check server environment variables.`,
        false,
        502
      );
    }
    if (status === 402) {
      throw new LlmError(
        "AI_CREDITS",
        `${cfg.label} account has insufficient credits. Please contact an administrator.`,
        false,
        502
      );
    }
    throw new LlmError(
      "AI_REQUEST_REJECTED",
      `${cfg.label} rejected the request (HTTP ${status}). Please retry.`,
      true,
      502
    );
  }

  throw (
    lastError ||
    new LlmError(
      "AI_UNAVAILABLE",
      `${cfg.label} is unavailable. Please retry.`,
      true,
      502
    )
  );
}
