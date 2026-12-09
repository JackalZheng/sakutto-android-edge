# Releasing

日本語: [RELEASING.md](RELEASING.md)

From a clean `main` checkout:

```bash
pnpm release patch
pnpm release minor
pnpm release major
```

The command refuses a dirty tree, including untracked files, and any branch other than `main`. It also refuses a version that is not newer than the highest `vX.Y.Z` tag merged into `main`. It bumps only the `version` in the root `package.json`; the five library packages are versioned separately. WXT copies the root value into the extension manifest, so do not set `version` or `version_name` in `wxt.config.ts`. It prepends a `CHANGELOG.md` section made from commit subjects since the previous `vX.Y.Z` tag, or from the whole history when no release tag exists. It commits `chore: release vX.Y.Z` and creates an annotated tag. If the tag cannot be created, that commit is removed. It does not push. The last line of output is the command to run:

```bash
git push --atomic origin main vX.Y.Z
```

The push is atomic, so if `main` is rejected the tag is not pushed either. Pushing that tag runs `.github/workflows/release.yml`. Pull requests do not run it. The workflow checks the tag against `package.json` and `CHANGELOG.md`, runs the same lint, format, typecheck, public API report (`pnpm api:check`), unit, and e2e checks as CI (with `fetch-depth: 0` so `tests/bench-fixtures.test.ts` can see history), then runs the existing package action with `from-source: true`. That action compiles wllama from source rather than restoring the CI wasm cache, runs `pnpm zip` (including the package audit), and smoke-tests the worker. The workflow then checks the built manifest version and opens a draft GitHub Release with the store zip attached and the changelog section as the notes. See [CI.md](CI.md).

## Libraries

The five `@sakutto/*` libraries under `packages/` (core, models, runtime-wllama, ocr, and pdf) use their own semver, separate from the extension. Changesets keeps them in one `fixed` group, so they always share a version. `pnpm release` bumps only the root `package.json`; it does not change library versions or create `libs-v*` tags.

Add a changeset for every library-affecting pull request:

```bash
pnpm changeset
```

Once the changesets are on `main`, version and tag the libraries separately from the extension:

```bash
pnpm changeset version
git add .
git commit -m "chore: release libraries vX.Y.Z"
pnpm release:libraries
git push --atomic origin main libs-vX.Y.Z
```

`pnpm changeset version` consumes the pending changesets, updates the five package versions, and writes each `packages/<name>/CHANGELOG.md`. `pnpm release:libraries` creates the annotated `libs-vX.Y.Z` tag only when `main` is clean, no changesets are pending, the five versions match, `libs-vX.Y.Z` does not already exist, and no equal or newer `libs-v*` tag is merged into HEAD. It does not push.

Pushing `libs-vX.Y.Z` runs [`.github/workflows/publish-libraries.yml`](../.github/workflows/publish-libraries.yml). The workflow fetches `origin/main` and refuses the tag unless its commit is an ancestor of `origin/main`. It checks the tag against every package version, builds wllama from source, runs `scripts/pack-libraries.mjs --keep-dist` to produce `dist` plus licenses and assets, and publishes only versions that are not on npm yet, in core → models → runtime-wllama → ocr → pdf order with `pnpm publish --provenance`. Publishing authenticates with npm trusted publishing (OIDC) and does not use an npm token (`NPM_TOKEN`). Each of the five packages must have a trusted publisher for this workflow (`publish-libraries.yml`) configured on npmjs.com. Extension `vX.Y.Z` tags do not publish libraries.

Public API is recorded in `packages/<name>/api-report.txt`, and CI runs `pnpm api:check`. For an intentional API change, run `pnpm api:update` and commit the updated reports in the same pull request.

## Chrome Web Store

Chrome Web Store upload uses the official API v2. It runs only when every repository secret below is set. Otherwise it logs a skip line and the draft release still proceeds. A tag push uploads only. It does not publish. Publishing submits the item for review:

```bash
gh workflow run release.yml --ref vX.Y.Z -f publish=true
```

Run that on the version tag. Re-running the original tag push does not publish. The GitHub Release stays a draft either way. The API updates the published item at https://chrome.google.com/webstore/detail/mhlbjjijfkoghmcjndgdimhdlfkhadfl.

Set these as GitHub Actions repository secrets only. Do not commit them, print them, or put them in `.env`.

- `CWS_EXTENSION_ID` — item id from the developer dashboard
- `CWS_CLIENT_ID` and `CWS_CLIENT_SECRET` — OAuth web client
- `CWS_REFRESH_TOKEN` — refresh token from the OAuth playground
- `CWS_PUBLISHER_ID` — publisher id required in the v2 API URL

The Google account needs 2-step verification. Fill in the store listing and privacy tabs before publishing.

Firefox packages are built by the `firefox` CI job. AMO signing and listed submit are the manual `AMO` workflow only. See [AMO_UPLOAD.md](AMO_UPLOAD.md). Secrets: `AMO_JWT_ISSUER`, `AMO_JWT_SECRET`.

1. In Google Cloud Console, enable the Chrome Web Store API.
2. Configure the OAuth consent screen as External, and add the item owner as a test user.
3. Create a web application OAuth client. Add `https://developers.google.com/oauthplayground` as an authorized redirect URI.
4. In the OAuth playground, use that client, request the scope `https://www.googleapis.com/auth/chromewebstore`, authorize as the account that owns the item, and exchange the code for a refresh token.
5. Copy the publisher id from the dashboard publisher settings, and the extension id from the item.
6. Store the five values as repository Actions secrets.

The model stored in OPFS is not downloaded again on an extension update unless the model changes. A store update keeps the extension id, so the origin and its OPFS directory (`sakutto`, from `navigator.storage.getDirectory()`) remain. The saved file stays ready while its SHA-256 and size match `packages/models/src/catalog.ts`. A new catalog hash or size, or a delete by the user, downloads the model again. An unpacked extension with a different id does not share that storage.

## chrome-webstore-upload-cli

[CWS_UPLOAD.en.md](CWS_UPLOAD.en.md) is the manual workflow that calls the same API v2 through `chrome-webstore-upload-cli`. It needs `CLIENT_ID`, `CLIENT_SECRET`, and `REFRESH_TOKEN`. A missing secret fails the run instead of skipping it. It does not run on pushes to `main`, and it publishes only when that dispatch input is selected. Those names are separate from the `CWS_*` secrets above.
