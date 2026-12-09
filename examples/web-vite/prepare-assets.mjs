import { cp, mkdir } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const publicDir = join(import.meta.dirname, 'public');
await mkdir(join(publicDir, 'vendor'), { recursive: true });
await cp(
  dirname(fileURLToPath(import.meta.resolve('@sakutto/runtime-wllama/assets/wllama.js'))),
  join(publicDir, 'vendor', 'wllama'),
  { recursive: true },
);
const ortDir = join(publicDir, 'ocr', 'ort');
await mkdir(ortDir, { recursive: true });
const dictionaryPath = import.meta.resolve('@sakutto/ocr/assets/pp-ocrv6-chars.txt');
await cp(fileURLToPath(dictionaryPath), join(publicDir, 'ocr', 'pp-ocrv6-chars.txt'));
const ortDist = dirname(fileURLToPath(import.meta.resolve('onnxruntime-web/wasm')));
for (const file of [
  'ort.wasm.min.mjs',
  'ort-wasm-simd-threaded.mjs',
  'ort-wasm-simd-threaded.wasm',
  'ort.webgpu.min.mjs',
  'ort-wasm-simd-threaded.jsep.mjs',
  'ort-wasm-simd-threaded.jsep.wasm',
]) {
  await cp(join(ortDist, file), join(ortDir, file));
}
await cp(
  fileURLToPath(new URL('../licenses/onnxruntime-ThirdPartyNotices.txt', dictionaryPath)),
  join(ortDir, 'ThirdPartyNotices.txt'),
);
