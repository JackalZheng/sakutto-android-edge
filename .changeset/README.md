# Changesets

This directory holds pending changesets for the five published `@sakutto/*` libraries.
The extension, site, examples, and other private packages are not versioned here.

The libraries form one fixed group, so they always share a version. Add a changeset for
every library-affecting change:

```sh
pnpm changeset
```

After the changesets land on `main`, version and tag the libraries separately from the
extension:

```sh
pnpm changeset version
git add .
git commit -m "chore: release libraries vX.Y.Z"
pnpm release:libraries
git push --atomic origin main libs-vX.Y.Z
```

See [docs/RELEASING.en.md](../docs/RELEASING.en.md) for the full process.
