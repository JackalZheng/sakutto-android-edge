import {
  ModelManager as ModelStoreManager,
  type ModelManagerOptions,
} from '@sakutto/models/manager';
import { abortError } from '@sakutto/core/engine/errors';
import type { BackendSelection } from '@sakutto/core/engine/in-browser/backend';
import type { LlamaRuntime } from '../in-browser/runtime';
import { DEFAULT_MODEL_ID, type ModelId } from '@sakutto/models/catalog';

export {
  INTEGRITY_SIZE_ERROR,
  INTEGRITY_DIGEST_ERROR,
  INTEGRITY_REVISION_ERROR,
  isModelIntegrityError,
} from '@sakutto/models/manager';

export interface LoadedModel {
  id: ModelId;
  runtime: LlamaRuntime;
  selection: BackendSelection;
}

interface RuntimeModelManagerOptions extends ModelManagerOptions {
  createRuntime: (blob: Blob, selection: BackendSelection) => Promise<LlamaRuntime>;
}

export class ModelManager extends ModelStoreManager {
  private loaded: LoadedModel | null = null;
  private loadChain: Promise<void> = Promise.resolve();
  private readonly createRuntime: RuntimeModelManagerOptions['createRuntime'];

  constructor(options: RuntimeModelManagerOptions) {
    super(options);
    this.createRuntime = options.createRuntime;
  }

  get loadedModel(): LoadedModel | null {
    return this.loaded;
  }

  protected override get loadedId(): ModelId | undefined {
    return this.loaded?.id;
  }

  protected override unloadModel(): Promise<void> {
    return this.unload();
  }

  modelBlob(modelId: ModelId = DEFAULT_MODEL_ID): Promise<Blob> {
    return this.open(modelId);
  }

  async unload(): Promise<void> {
    const current = this.loaded;
    this.loaded = null;
    if (!current) return;

    try {
      await current.runtime.dispose();
    } catch {
      // A runtime that fails to dispose is already unusable.
    }

    const entry = this.entry(current.id);
    this.notify({
      id: current.id,
      state: 'ready',
      received: entry.size,
      total: entry.size,
      progress: 1,
    });
  }

  async ensureLoaded(
    modelId: ModelId,
    selection: BackendSelection,
    options: { signal?: AbortSignal } = {},
  ): Promise<LoadedModel> {
    const run = async (): Promise<LoadedModel> => {
      if (this.loaded && this.matchesLoaded(this.loaded, modelId, selection)) return this.loaded;
      if (options.signal?.aborted) throw abortError();

      await this.unload();
      const total = this.entry(modelId).size;
      const blob = await this.open(modelId, {
        ...options,
        onOpen: ({ received }) =>
          this.notify({ id: modelId, state: 'loading', received, total, progress: 1 }),
      });
      const runtime = await this.createRuntime(blob, selection);
      const loaded: LoadedModel = { id: modelId, runtime, selection };
      this.loaded = loaded;
      this.notify({ id: modelId, state: 'loaded', received: total, total, progress: 1 });
      return loaded;
    };

    const result = this.loadChain.then(run, run);
    this.loadChain = result.then(
      () => undefined,
      () => undefined,
    );
    return result;
  }

  private matchesLoaded(
    loaded: LoadedModel,
    modelId: ModelId,
    selection: BackendSelection,
  ): boolean {
    return (
      loaded.id === modelId &&
      loaded.selection.backend === selection.backend &&
      loaded.selection.nThreads === selection.nThreads &&
      loaded.selection.nGpuLayers === selection.nGpuLayers &&
      loaded.selection.nParallel === selection.nParallel &&
      loaded.selection.nCtx === selection.nCtx &&
      (loaded.selection.webgpuTuning ?? []).join('+') === (selection.webgpuTuning ?? []).join('+')
    );
  }
}
