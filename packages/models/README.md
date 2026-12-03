# @sakutto/models

Verified PLaMo and PP-OCRv6 downloads, resumable files and storage adapters.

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
