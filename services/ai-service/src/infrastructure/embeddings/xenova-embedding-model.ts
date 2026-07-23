import { Injectable } from '@nestjs/common';
import { EmbeddingModel } from '../../application/ports/embedding-model.port';

/** Minimal shape of a Xenova feature-extraction pipeline output tensor. */
interface FeatureTensor {
  data: Float32Array | number[];
  dims: number[];
}
type FeatureExtractor = (
  input: string | string[],
  options: { pooling: 'mean'; normalize: boolean },
) => Promise<FeatureTensor>;

/**
 * Local, open embedding model via `@xenova/transformers` (ONNX runtime). Default
 * model `Xenova/all-MiniLM-L6-v2` produces 384-d sentence embeddings with mean
 * pooling + L2 normalisation (cosine-ready). Running in-process avoids a second
 * API key and keeps knowledge data local (architecture doc 2.6).
 *
 * The heavy library is imported lazily on first use so module load (and Jest
 * coverage instrumentation) never pulls the ONNX runtime. This adapter is
 * excluded from unit coverage; its contract is exercised via the port with a
 * fake in the use-case tests.
 */
@Injectable()
export class XenovaEmbeddingModel implements EmbeddingModel {
  private extractorPromise?: Promise<FeatureExtractor>;

  constructor(
    private readonly modelName: string,
    private readonly dim: number,
  ) {}

  dimension(): number {
    return this.dim;
  }

  name(): string {
    return this.modelName;
  }

  async embed(texts: string[]): Promise<number[][]> {
    if (texts.length === 0) {
      return [];
    }
    const extractor = await this.loadExtractor();
    const vectors: number[][] = [];
    // Sequential to bound peak memory; batches here are small (chunks per call).
    for (const text of texts) {
      const tensor = await extractor(text, { pooling: 'mean', normalize: true });
      const data = tensor.data as ArrayLike<number>;
      if (!data || data.length < this.dim) {
        throw new Error(
          `embedding model "${this.modelName}" returned ${data?.length ?? 0} ` +
            `dimensions, expected at least ${this.dim}`,
        );
      }
      vectors.push(Array.from(data).slice(0, this.dim));
    }
    return vectors;
  }

  private loadExtractor(): Promise<FeatureExtractor> {
    if (!this.extractorPromise) {
      this.extractorPromise = import('@xenova/transformers').then((mod) =>
        (mod as unknown as {
          pipeline: (task: string, model: string) => Promise<FeatureExtractor>;
        }).pipeline('feature-extraction', this.modelName),
      );
    }
    return this.extractorPromise;
  }
}
