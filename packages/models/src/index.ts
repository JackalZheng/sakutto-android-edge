import { DEFAULT_MODEL_ID, getModel, type ModelId, type ModelLicenseId } from './catalog';
import type { DownloadProgress } from './download';
import { ModelManager, type ModelManagerOptions } from './manager';

export { AssetManager, type AssetManagerOptions, type AssetDownloadOptions } from './asset-manager';
export type { AssetBundle, AssetFile, AssetPin, AssetStatus } from './asset';
export {
  DEFAULT_MODEL_ID,
  HIGH_QUALITY_MODEL_ID,
  LARGE_MODEL_BYTES,
  MODEL_CATALOG,
  MODEL_LICENSES,
  SELECTABLE_MODEL_IDS,
  getModel,
  isGpuExperimentalModel,
  isModelId,
  modelLicense,
  modelPromptFormat,
  type ModelEntry,
  type ModelId,
  type ModelLicense,
  type ModelLicenseId,
  type PromptFormat,
} from './catalog';
export type { DownloadProgress } from './download';
export type { ModelFileStore, ModelFileWriter, ModelFileStat, StorageEstimate } from './file-store';
export type { ModelStatus, ModelState } from './status';
export {
  DEFAULT_OCR_TIER,
  getOcrTier,
  isOcrTier,
  OCR_CHARSET,
  OCR_MODEL_CATALOG,
  OCR_TIER_CATALOG,
  SELECTABLE_OCR_TIERS,
  type OcrModelEntry,
  type OcrModelId,
  type OcrModelRole,
  type OcrModelWithRole,
  type OcrTier,
  type OcrTierEntry,
} from './ocr-catalog';

export interface ModelDownloadOptions {
  acceptLicense: ModelLicenseId;
  signal?: AbortSignal;
  onProgress?: (progress: DownloadProgress) => void;
}

export type CreateModelManagerOptions = Pick<
  ModelManagerOptions,
  'store' | 'fetchImpl' | 'onStatus'
>;

export function createModelManager(options: CreateModelManagerOptions) {
  const manager = new ModelManager(options);
  return {
    status: (id: ModelId = DEFAULT_MODEL_ID) => manager.status(id),
    open: (id: ModelId = DEFAULT_MODEL_ID, signal?: AbortSignal) =>
      manager.open(id, signal ? { signal } : {}),
    async download(id: ModelId, { acceptLicense, signal, onProgress }: ModelDownloadOptions) {
      const required = getModel(id).license;
      if (acceptLicense !== required) {
        throw new TypeError(
          required === 'plamo-community'
            ? 'PLaMo downloads require explicit acceptance of the PLaMo Community License.'
            : `Downloading ${id} requires explicit acceptance of ${required}.`,
        );
      }
      await manager.download(id, {
        signal: signal ?? new AbortController().signal,
        ...(onProgress ? { onProgress } : {}),
      });
    },
    remove: (id: ModelId) => manager.deleteModel(id),
  };
}
