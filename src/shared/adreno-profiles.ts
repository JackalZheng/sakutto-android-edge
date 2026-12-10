// The Adreno WebGPU profiles live in @sakutto/core next to the backend that applies them, so the
// library compiles on its own (`pnpm api:check`). The extension keeps importing them from here.
export * from '@sakutto/core/engine/in-browser/adreno-profiles';
