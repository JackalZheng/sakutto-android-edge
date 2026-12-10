# Instructions for AI coding agents

This is the canonical guide for AI coding agents in this repository. Read [CONTRIBUTING.md](CONTRIBUTING.md) for setup and PR mechanics, plus the docs for the area you touch: `docs/TRANSLATING.md` for UI strings, `docs/CI.md` for workflows, `bench/README.md` for performance, and the relevant `docs/design/` or `docs/dev/` note for PDF, OCR, captions, model storage, permissions, or Firefox behavior.

## Non-negotiables

- Do not add steps for extension users or for development. Existing setup, build, test, and release commands must keep working unless the maintainer explicitly approves a new workflow.
- Do not add a remote service, telemetry, analytics, account requirement, or hidden network call for page content. The existing experimental local server is the only user-controlled exception: text may go only to the address the user configured, and a non-local address requires the existing explicit consent. Do not weaken that consent path.
- Do not commit secrets, model weights, generated wllama output, private fixtures, or private page content. Do not paste them into issues, PRs, screenshots, or logs.
- Do not add install-time host permissions (`host_permissions` or content script matches) or new manifest permissions without explicit repo owner approval. Runtime optional permissions are the only allowed path. Do not change permission tests to make them pass.
- Do not disable tests, weaken assertions, broaden ignores, or narrow an input just to hide a failure.
- Do not change release versions, tags, signing secrets, store metadata, or release workflows unless the task is explicitly about them.
- Update `PRIVACY.md` and `site/content/PRIVACY.md`, including their "Last updated" / 最終更新 dates, only when data collection, external transmission destinations, or permissions actually change. Do not edit them for bug fixes, UI-only changes, or unrelated docs. Keep policy text to the important points rather than adding detailed unrelated information on each change, and keep the two files in sync when they must match.
- Caches that skip a safety check (GPU output validation, WebGPU capability checks) must key on adapter/driver info, not only the user agent, or expire.
- Keep site-specific hacks and hardcoded per-site strings out of shared/core translation code.

## Shape of the change

- Search existing issues, PRs, docs, tests, and git history before proposing a fix. Do not silently retry an approach the maintainer already rejected.
- Do not restore behavior `main` removed on purpose (for example, warming the model on service-worker start); read the comments around the code first.
- Keep one PR to one understandable change. Do not mix in unrelated cleanup, formatting, dependency updates, or renames.
- Performance or refactor changes must not silently change translation output or UX timing (caption split thresholds, debounce delays, paragraph batching, context per request); state it in the PR and isolate it when possible.
- Check open PRs on GitHub before assigning a wllama patch number so numbers do not collide.
- Make the smallest maintainable change that fixes the root cause, following the surrounding style.

## Library releases

The five `@sakutto/*` libraries under `packages/` are released with Changesets as one fixed group, independently from the extension.

- Any change under `packages/*` needs a new `.changeset/*.md` with the correct semver bump, following the YAML and summary style of existing changesets (e.g. `.changeset/tame-pandas-count.md`). Extension-only changes do not bump library versions.
- `packages/*` must not import extension-only modules, including `@/...` paths that resolve to extension `src`.
- Libraries follow semver. Breaking changes go only in a major release. Deprecate an API first with `@deprecated` JSDoc and a runtime warning where reasonable, keep it for at least one minor, then remove it in the next major.
- Mark experimental APIs clearly in their names, JSDoc, or documentation.
- Run `pnpm api:check`. For an intentional public API change, run `pnpm api:update` and commit the updated `packages/*/api-report.txt` reports in the same PR.
- Release with `pnpm changeset version`, then `pnpm release:libraries` and the `libs-vX.Y.Z` tag. `pnpm release` does not create library tags. See `docs/RELEASING.md`.

## Verification

The default local gate is:

```sh
pnpm lint && pnpm format:check && pnpm typecheck && pnpm test
```

Run `pnpm test:e2e` when extension behavior, browser integration, executable examples, scripts, or content-script paths change. The e2e fixture suite uses Chromium and a fake engine without downloading the model. It is useful evidence for what it covers, but it does not prove real-model, WebGPU, CPU/WASM, or Firefox-specific behavior. Use the appropriate bench in `bench/README.md` for performance, a real-model run when model behavior matters, or a manual Firefox check for Firefox-only paths; if that verification is not available, state plainly what is untested.

Match the proof to the risk:

- **Bug:** reproduce before editing, fix the root cause, add a regression test when automatable, and show the original case passing after the fix.
- **UI or copy:** open the rendered UI. Use before/after screenshots or a recording for visible changes, and check English and Japanese when locale-dependent behavior changes.
- **Performance or memory:** measure before/after on the same machine, input, browser, and runtime path; do not mix CPU and GPU numbers.
- **PDF or OCR:** compare the same public or committed input, page, and inspection conditions before/after; show the affected area.
- **Refactor or library extraction:** prove behavior is unchanged with tests, e2e fixtures, artifact comparison, or the same runtime flow. Do not add setup steps for the extension or its developers.
- **New code paths:** startup/preload, caches, parallel paths, and skip logic need automated tests.

## Multilingual work

- Put user-visible strings in `public/_locales/<lang>/messages.json` through the existing i18n path; do not hard-code new copy in source.
- Add, change, or remove every key in every catalog in the same PR. Preserve `$TOKEN$` placeholders, brand names, licence facts, and model facts. Machine-generated translations are drafts and must be reviewed. Follow `docs/TRANSLATING.md` and run `pnpm i18n:check`.
- Update both sides of an existing English/Japanese document pair in the same PR, keeping commands, paths, numbers, and constraints aligned.
- Prefer locale-independent logic and layout. Branch on language only when the browser, engine, or a documented language fact requires it.

## Before opening or updating a PR

- Re-read the final diff as the maintainer. Remove unrelated formatting, generated files, dead code, and speculative changes.
- Use the repository's existing title and commit style. Prefixes such as `fix:`, `docs:`, and `chore:` are optional; internal automation or batch labels are not part of the public change.
- Write the PR body in Japanese or English, following the template. Put the evidence in view, include a command or steps to try the change, and state anything untested. Do not claim a check that did not run.
- Treat CI and review feedback as part of the task. Do not merge, close another person's work, force-push over it, or bypass review gates unless the maintainer explicitly instructs it.
