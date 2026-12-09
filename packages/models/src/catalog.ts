import type { PromptFormat } from '@sakutto/core/engine/prompt/model-prompt';

export type { PromptFormat };

export type ModelId =
  | 'qwen3-0.6b-q4_k_m'
  | 'plamo-3-translate-0.8b-q4_k_m'
  | 'gemma-3-1b-it-q4_k_m'
  | 'qwen3-1.7b-q4_k_m'
  | 'hy-mt2-1.8b-q4_k_m'
  | 'plamo-3-translate-2b-q4_k_m';

/** One officially published blob of a model file. */
export interface ModelRevision {
  commit: string;
  size: number;
  sha256: string;
}

export type ModelLicenseId = 'plamo-community' | 'apache-2.0' | 'gemma';

export interface ModelLicense {
  id: ModelLicenseId;
  /** Display name, untranslated. */
  name: string;
  /** Where the full terms live (bundled copy for PLaMo, upstream for the others). */
  url: string;
}

export const MODEL_LICENSES: Readonly<Record<ModelLicenseId, ModelLicense>> = Object.freeze({
  'plamo-community': {
    id: 'plamo-community',
    name: 'PLaMo Community License',
    url: 'https://plamo.preferredai.jp/info/plamo-community-license-en',
  },
  'apache-2.0': {
    id: 'apache-2.0',
    name: 'Apache-2.0',
    url: 'https://www.apache.org/licenses/LICENSE-2.0',
  },
  gemma: {
    id: 'gemma',
    name: 'Gemma Terms of Use',
    url: 'https://ai.google.dev/gemma/terms',
  },
});

export interface ModelEntry {
  id: ModelId;
  /** Display name, untranslated (product names). */
  name: string;
  params: '0.6B' | '0.8B' | '1B' | '1.7B' | '1.8B' | '2B';
  quantization: 'Q4_K_M';
  /** llama.cpp architecture name in the GGUF (`general.architecture`). */
  architecture: 'plamo3' | 'qwen3' | 'gemma3' | 'hunyuan-dense';
  /** Transformer blocks (`<arch>.block_count`). */
  layers: number;
  /** How the translation prompt is built. */
  format: PromptFormat;
  license: ModelLicenseId;
  /**
   * Known to drift from the CPU result on Adreno WebGPU. "Automatic" keeps these on the CPU
   * on an Adreno GPU; WebGPU stays available as an explicit choice.
   */
  gpuExperimental: boolean;
  /** Translation-only model (PLaMo 3 Translate, Hy-MT2) rather than a general chat model. */
  translationModel: boolean;
  repository: string;
  file: string;
  /** Revision used for new downloads. Always the first item of `revisions`. */
  commit: string;
  size: number;
  sha256: string;
  url: string;
  /** Every known official revision, including the one we download by default. */
  revisions: readonly ModelRevision[];
}

/**
 * The scalar pin fields plus the optional revision list. Verification helpers accept this
 * narrower shape so callers with a single-revision test fixture keep working unchanged.
 */
export type RevisionPin = Pick<ModelEntry, 'commit' | 'size' | 'sha256'> &
  Partial<Pick<ModelEntry, 'revisions'>>;

const HUGGING_FACE = 'https://huggingface.co';

function resolveUrl(repository: string, commit: string, file: string): string {
  return `${HUGGING_FACE}/${repository}/resolve/${commit}/${file}`;
}

/** The moving upstream URL used by the pin checker, never by the extension downloader. */
export function latestUrl(entry: Pick<ModelEntry, 'repository' | 'file'>): string {
  return resolveUrl(entry.repository, 'main', entry.file);
}

/** Known official revisions, falling back to the scalar pin for single-revision callers. */
export function knownRevisions(entry: RevisionPin): readonly ModelRevision[] {
  if (entry.revisions && entry.revisions.length > 0) return entry.revisions;
  return [{ commit: entry.commit, size: entry.size, sha256: entry.sha256 }];
}

export function revisionForSize(entry: RevisionPin, size: number): ModelRevision | undefined {
  return knownRevisions(entry).find((revision) => revision.size === size);
}

export function revisionForDigest(entry: RevisionPin, digest: string): ModelRevision | undefined {
  return knownRevisions(entry).find((revision) => revision.sha256 === digest);
}

function defineModel(
  model: Omit<ModelEntry, 'commit' | 'size' | 'sha256' | 'url'> & {
    revisions: readonly ModelRevision[];
  },
): ModelEntry {
  const revision = model.revisions[0];
  if (!revision) throw new Error(`No official revision for ${model.id}`);
  return {
    ...model,
    commit: revision.commit,
    size: revision.size,
    sha256: revision.sha256,
    url: resolveUrl(model.repository, revision.commit, model.file),
  };
}

const QWEN3_0_6B = defineModel({
  id: 'qwen3-0.6b-q4_k_m',
  name: 'Qwen3 0.6B',
  params: '0.6B',
  quantization: 'Q4_K_M',
  architecture: 'qwen3',
  layers: 28,
  format: 'qwen3',
  license: 'apache-2.0',
  gpuExperimental: true,
  translationModel: false,
  repository: 'unsloth/Qwen3-0.6B-GGUF',
  file: 'Qwen3-0.6B-Q4_K_M.gguf',
  revisions: [
    {
      commit: '50968a4468ef4233ed78cd7c3de230dd1d61a56b',
      size: 396_705_472,
      sha256: 'ac2d97712095a558e31573f62f466a3f9d93990898b0ec79d7c974c1780d524a',
    },
  ],
});

const ZERO_EIGHT = defineModel({
  id: 'plamo-3-translate-0.8b-q4_k_m',
  name: 'PLaMo 3 Translate 0.8B',
  params: '0.8B',
  quantization: 'Q4_K_M',
  architecture: 'plamo3',
  layers: 16,
  format: 'plamo3',
  license: 'plamo-community',
  gpuExperimental: false,
  translationModel: true,
  repository: 'pfnet/plamo-3-translate-0.8b-GGUF',
  file: 'plamo-3-translate-0.8b-Q4_K_M.gguf',
  // The download default is listed first; the remaining revisions follow publish order.
  revisions: [
    {
      commit: 'dbeb0856cb0b004b484f190bb71dd65876297013',
      size: 573_123_200,
      sha256: '923b2f28a9856de1b8b3b610a7e59ded0b14d007466fd5dd526e6a9ecaadafdd',
    },
    {
      commit: '03891e907db8a43c97d3a7c75add125cc6d1f96a',
      size: 573_116_288,
      sha256: '3dbb09295bfd3350231ba0dba92bc72cb14111ef1b034e37dad39d581bd86b9c',
    },
    {
      commit: 'e11a613b483edceab3450941f18cc79307fc93e9',
      size: 573_125_696,
      sha256: 'ff10c4aed0c478af8be61fe4d22fb463c0f639acfc168012062efba35ccbdd48',
    },
    {
      commit: '0c4af2b003fdd94b6868aa955414c1c86ee96997',
      size: 573_125_952,
      sha256: '73a1d942d8ab1e654d83898d997b8b4808c32ba669b378df612230989d18f079',
    },
    {
      commit: 'e10c327b7a7ce84ffc427cb4b09360b781429fda',
      size: 573_126_848,
      sha256: '70891ec70dc7ab4205745a38307867c2881b99239f20327927633abfe4bc9ec6',
    },
    {
      commit: '7de4409f84a9d70e3a5e87b81e84883d49f77b58',
      size: 573_126_848,
      sha256: '70891ec70dc7ab4205745a38307867c2881b99239f20327927633abfe4bc9ec6',
    },
  ],
});

const GEMMA3_1B = defineModel({
  id: 'gemma-3-1b-it-q4_k_m',
  name: 'Gemma 3 1B IT',
  params: '1B',
  quantization: 'Q4_K_M',
  architecture: 'gemma3',
  layers: 26,
  format: 'gemma3',
  license: 'gemma',
  gpuExperimental: true,
  translationModel: false,
  repository: 'ggml-org/gemma-3-1b-it-GGUF',
  file: 'gemma-3-1b-it-Q4_K_M.gguf',
  revisions: [
    {
      commit: 'f9c28bcd85737ffc5aef028638d3341d49869c27',
      size: 806_058_240,
      sha256: '8ccc5cd1f1b3602548715ae25a66ed73fd5dc68a210412eea643eb20eb75a135',
    },
  ],
});

const QWEN3_1_7B = defineModel({
  id: 'qwen3-1.7b-q4_k_m',
  name: 'Qwen3 1.7B',
  params: '1.7B',
  quantization: 'Q4_K_M',
  architecture: 'qwen3',
  layers: 28,
  format: 'qwen3',
  license: 'apache-2.0',
  gpuExperimental: true,
  translationModel: false,
  repository: 'unsloth/Qwen3-1.7B-GGUF',
  file: 'Qwen3-1.7B-Q4_K_M.gguf',
  revisions: [
    {
      commit: 'd7f544eead698dbd1f15126ef60b45a1e1933222',
      size: 1_107_409_472,
      sha256: 'b139949c5bd74937ad8ed8c8cf3d9ffb1e99c866c823204dc42c0d91fa181897',
    },
  ],
});

const HY_MT2 = defineModel({
  id: 'hy-mt2-1.8b-q4_k_m',
  name: 'Hy-MT2 1.8B',
  params: '1.8B',
  quantization: 'Q4_K_M',
  architecture: 'hunyuan-dense',
  layers: 32,
  format: 'hy-mt',
  license: 'apache-2.0',
  gpuExperimental: false,
  translationModel: true,
  repository: 'tencent/Hy-MT2-1.8B-GGUF',
  file: 'Hy-MT2-1.8B-Q4_K_M.gguf',
  revisions: [
    {
      commit: 'a0c709d9fac510f2c807aa3af52872340dc37a4a',
      size: 1_133_080_448,
      sha256: 'dc5f44fcf1fa496ee7ad725982c0c8c553a4de00259b53af84c4b89fb0c06699',
    },
  ],
});

const TWO = defineModel({
  id: 'plamo-3-translate-2b-q4_k_m',
  name: 'PLaMo 3 Translate 2B',
  params: '2B',
  quantization: 'Q4_K_M',
  architecture: 'plamo3',
  layers: 24,
  format: 'plamo3',
  license: 'plamo-community',
  gpuExperimental: false,
  translationModel: true,
  repository: 'pfnet/plamo-3-translate-2b-GGUF',
  file: 'plamo-3-translate-2b-Q4_K_M.gguf',
  // The download default is listed first; the remaining distinct blobs follow publish order.
  revisions: [
    {
      commit: '232fbd7916519edecddfdae0beae7e76fe70453f',
      size: 1_807_199_392,
      sha256: 'f36d0813dd95573a852ab5d76e374c543632d9e292929e922bcdbf7e53b494e0',
    },
    {
      commit: 'f2b4599dff9b3e45c62567eac15e83186b4cb64e',
      size: 1_807_192_480,
      sha256: '2c288ecc7ebfe60c3561726580da3583767f3c41ca3ef5c6825bf6c4cc060787',
    },
    {
      commit: '4e4500666915b3a2cc0d667b64d9745c0821b63c',
      size: 1_807_201_888,
      sha256: 'ac60fbb2e392349a6d3b53c7903655005377cf543703ad3869b31ab5d96a7ffb',
    },
    {
      commit: 'd44589ecd5287cd64452e9cd1e2cfdad904fe216',
      size: 1_807_202_144,
      sha256: '2189a8a0b4b359f59443ec36cfb9c9c3f603a678c00dbcee8598b3f7ea7c12fb',
    },
    {
      commit: 'caf0267797e8a4ae418e7d8c480746be2ea6040c',
      size: 1_807_203_040,
      sha256: '1ffd9073afcc70e35ccc942428aa2b73d7aa2b9ea779bf504b775369e0276c13',
    },
  ],
});

/** All models, smallest file first; this is the order the settings list them in. */
export const MODEL_LIST: readonly ModelEntry[] = Object.freeze([
  QWEN3_0_6B,
  ZERO_EIGHT,
  GEMMA3_1B,
  QWEN3_1_7B,
  HY_MT2,
  TWO,
]);

export const MODEL_CATALOG: Readonly<Record<ModelId, ModelEntry>> = Object.freeze({
  'qwen3-0.6b-q4_k_m': QWEN3_0_6B,
  'plamo-3-translate-0.8b-q4_k_m': ZERO_EIGHT,
  'gemma-3-1b-it-q4_k_m': GEMMA3_1B,
  'qwen3-1.7b-q4_k_m': QWEN3_1_7B,
  'hy-mt2-1.8b-q4_k_m': HY_MT2,
  'plamo-3-translate-2b-q4_k_m': TWO,
});

export const DEFAULT_MODEL_ID: ModelId = ZERO_EIGHT.id;

export const HIGH_QUALITY_MODEL_ID: ModelId = TWO.id;

export const SELECTABLE_MODEL_IDS: readonly ModelId[] = MODEL_LIST.map((model) => model.id);

const MODEL_IDS: ReadonlySet<string> = new Set<ModelId>(SELECTABLE_MODEL_IDS);

export function isModelId(value: unknown): value is ModelId {
  return typeof value === 'string' && MODEL_IDS.has(value);
}

export function getModel(modelId: ModelId): ModelEntry {
  return MODEL_CATALOG[modelId];
}

/** The prompt format of a model id; unknown ids (tests, old records) get PLaMo's. */
export function modelPromptFormat(modelId: string): PromptFormat {
  return isModelId(modelId) ? MODEL_CATALOG[modelId].format : 'plamo3';
}

export function isGpuExperimentalModel(modelId: string): boolean {
  return isModelId(modelId) && MODEL_CATALOG[modelId].gpuExperimental;
}

export function modelLicense(modelId: ModelId): ModelLicense {
  return MODEL_LICENSES[MODEL_CATALOG[modelId].license];
}

/** Over 1 GB: the settings suggest the low-memory Adreno profile and warn on a phone. */
export const LARGE_MODEL_BYTES = 1_000_000_000;
