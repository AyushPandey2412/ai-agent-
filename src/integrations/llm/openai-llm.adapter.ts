import {
  RetryableJobError,
  TerminalJobError,
} from "../../../apps/worker/src/queues/document-processing.queue.js";
import {
  buildExtractionUserPrompt,
  EXTRACTION_PROMPT_VERSION,
  EXTRACTION_SYSTEM_PROMPT,
} from "./extraction-prompt.js";
import type {
  LlmExtractionAdapter,
  LlmExtractionResponse,
} from "./llm.interface.js";

export interface OpenAiAdapterOptions {
  apiKey: string;
  model: string;
  timeoutMs: number;
  baseUrl?: string;
}

export class OpenAiExtractionAdapter implements LlmExtractionAdapter {
  public readonly providerName = "openai";
  public readonly modelName: string;
  private readonly apiKey: string;
  private readonly timeoutMs: number;
  private readonly baseUrl: string;

  constructor(options: OpenAiAdapterOptions) {
    if (!options.apiKey) {
      throw new Error("LLM_API_KEY is required when LLM_PROVIDER=openai");
    }
    this.apiKey = options.apiKey;
    this.modelName = options.model;
    this.timeoutMs = options.timeoutMs;
    this.baseUrl = options.baseUrl ?? "https://api.openai.com/v1";
  }

  async extractInvoice(ocrText: string): Promise<LlmExtractionResponse> {
    let response: Response;
    try {
      response = await fetch(`${this.baseUrl}/chat/completions`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          authorization: `Bearer ${this.apiKey}`,
        },
        body: JSON.stringify({
          model: this.modelName,
          temperature: 0,
          max_tokens: 2000,
          response_format: { type: "json_object" },
          messages: [
            { role: "system", content: EXTRACTION_SYSTEM_PROMPT },
            { role: "user", content: buildExtractionUserPrompt(ocrText) },
          ],
        }),
        signal: AbortSignal.timeout(this.timeoutMs),
      });
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Network error calling OpenAI";
      throw new RetryableJobError("LLM_REQUEST_FAILED", message);
    }

    if (response.status === 429 || response.status >= 500) {
      throw new RetryableJobError(
        `LLM_HTTP_${response.status}`,
        `Transient OpenAI error: HTTP ${response.status}`,
      );
    }

    if (!response.ok) {
      throw new TerminalJobError(
        `LLM_HTTP_${response.status}`,
        `Non-retryable OpenAI error: HTTP ${response.status}`,
      );
    }

    const data = (await response.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
      usage?: { prompt_tokens?: number; completion_tokens?: number };
    };

    const rawJsonText = data.choices?.[0]?.message?.content ?? "";
    if (!rawJsonText) {
      throw new RetryableJobError(
        "LLM_EMPTY_RESPONSE",
        "OpenAI returned an empty completion",
      );
    }

    return {
      provider: this.providerName,
      model: this.modelName,
      promptVersion: EXTRACTION_PROMPT_VERSION,
      rawJsonText,
      promptTokens: data.usage?.prompt_tokens ?? null,
      completionTokens: data.usage?.completion_tokens ?? null,
    };
  }
}
