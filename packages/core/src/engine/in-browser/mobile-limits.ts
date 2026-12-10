/**
 * Conservative engine limits for a phone: fewer threads, smaller batch. They live in the library
 * because the backend caps phone loads with them; the extension re-exports them from
 * `src/shared/mobile.ts`.
 */
export const MOBILE_MAX_THREADS = 4;
export const MOBILE_MAX_BATCH = 256;
