# @sakutto/models

Verified PLaMo and PP-OCRv6 downloads, resumable files and storage adapters.

## Install

```sh
npm install @sakutto/models
```

## Browser example

```ts
import { createModelManager, DEFAULT_MODEL_ID } from '@sakutto/models';
import { openOpfsModelStore } from '@sakutto/models/browser';

const models = createModelManager({ store: await openOpfsModelStore('my-app') });
// Call this only after the user accepts the PLaMo Community License.
await models.download(DEFAULT_MODEL_ID, { acceptLicense: 'plamo-community' });
const file = await models.open();
```

Use `@sakutto/models/node` and `await openNodeModelStore(directory)` for a private, app-owned
filesystem directory, or implement `ModelFileStore`. `open` never downloads missing files.
Downloads use pinned revisions and verify size and SHA-256 before committing files. Model weights
are not shipped in this package. The code is MIT; the PLaMo and PaddleOCR assets retain their
respective licenses, included under `dist/licenses`.

## PLaMo model license

PLaMo is distributed under Preferred Networks' PLaMo Community License, not MIT. Commercial use
has conditions that you must check in the license yourself. Products built with PLaMo should show
"Built with PLaMo", and derivative models must include "PLaMo" in their name.

- [PLaMo Community License (English)](https://plamo.preferredai.jp/info/plamo-community-license-en)
- [PLaMo Community License (日本語)](https://plamo.preferredai.jp/info/plamo-community-license-ja)

This section is a summary, not legal advice. Model weights are not included in this package.
