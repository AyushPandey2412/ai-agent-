import { createHash } from "node:crypto";

export const EMBEDDING_DIMENSIONS = 1536;

export interface EmbeddingAdapter {
  readonly modelName: string;
  embed(text: string): Promise<number[]>;
}

/**
 * Formats a numeric vector as a PostgreSQL pgvector literal: `[0.1,0.2,...]`.
 */
export function toPgVectorLiteral(vector: number[]): string {
  return `[${vector.join(",")}]`;
}

/**
 * Deterministic 1536-dim embedding adapter for local development and tests.
 */
export class MockEmbeddingAdapter implements EmbeddingAdapter {
  public readonly modelName = "mock-embedding-1536";

  async embed(text: string): Promise<number[]> {
    const vec = new Array<number>(EMBEDDING_DIMENSIONS).fill(0);
    const tokens = text
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .filter((t) => t.length >= 2);

    if (tokens.length === 0) {
      vec[0] = 1;
      return vec;
    }

    for (const token of tokens) {
      const digest = createHash("sha256").update(token).digest();
      const idx = digest.readUInt16BE(0) % EMBEDDING_DIMENSIONS;
      vec[idx] = (vec[idx] ?? 0) + 1;
    }

    const norm = Math.sqrt(vec.reduce((sum, v) => sum + v * v, 0)) || 1;
    return vec.map((v) => Math.round((v / norm) * 1_000_000) / 1_000_000);
  }
}

export class OpenAiEmbeddingAdapter implements EmbeddingAdapter {
  public readonly modelName: string;
  private readonly apiKey: string;
  private readonly timeoutMs: number;

  constructor(options: { apiKey: string; model: string; timeoutMs: number }) {
    if (!options.apiKey) {
      throw new Error("LLM_API_KEY is required for OpenAiEmbeddingAdapter");
    }
    this.apiKey = options.apiKey;
    this.modelName = options.model;
    this.timeoutMs = options.timeoutMs;
  }

  async embed(text: string): Promise<number[]> {
    const response = await fetch("https://api.openai.com/v1/embeddings", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${this.apiKey}`,
      },
      body: JSON.stringify({
        model: this.modelName,
        input: text,
      }),
      signal: AbortSignal.timeout(this.timeoutMs),
    });

    if (!response.ok) {
      throw new Error(`OpenAI embeddings failed with HTTP ${response.status}`);
    }

    const data = (await response.json()) as {
      data?: Array<{ embedding?: number[] }>;
    };
    const embedding = data.data?.[0]?.embedding;
    if (!embedding || embedding.length !== EMBEDDING_DIMENSIONS) {
      throw new Error("Invalid embedding dimensions returned from OpenAI");
    }
    return embedding;
  }
}
