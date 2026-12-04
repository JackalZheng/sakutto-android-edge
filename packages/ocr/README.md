# @sakutto/ocr

## Install

```sh
npm install @sakutto/ocr onnxruntime-web
```

Use `OcrPipeline` with your own tensor runner, or import the browser PP-OCRv6 runtime:

```ts
import { createWebOcr } from '@sakutto/ocr/web';

const ocr = await createWebOcr({ assets: verifiedAssetManager, dictionary: dictionaryText });
try {
  console.log((await ocr.recognize(canvasImageData)).text);
} finally {
  await ocr.release();
}
```

Use the `@sakutto/models` `AssetManager` with `OCR_TIER_CATALOG` to explicitly download and verify
detector and recognizer weights before creating the runtime. Serve the pinned ONNX Runtime Web
modules and matching WASM files from the `onnxruntime-web` peer at `/ocr/ort/` or pass a
same-origin `assetBase`. See [`examples/web-vite/prepare-assets.mjs`](https://github.com/jammaru/sakutto/blob/main/examples/web-vite/prepare-assets.mjs) for the exact file list.
Supply the bundled dictionary text from
`dist/assets/pp-ocrv6-chars.txt`. Images and OCR output remain local; browser sessions are reusable.
WebGPU is opportunistic, with a single-threaded WASM fallback. Weights are not included.
