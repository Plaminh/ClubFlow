# Seed modules

`npm run seed` (in `server/`; the runner is `server/src/db/seed.js`) drops the `public` schema,
applies every migration, then runs every `.js` module in this folder in file-name order, all inside
one transaction. Running it again gives the same state.

Each module uses the number of the migration whose tables it fills (`010-users.js` fills the
tables of `migrations/010-users.sql`), so a table is seeded after the tables it references:

```js
// database/seeds/010-users.js
export default async function seed(client, { uploadDir, appToday }) {
  await client.query('INSERT INTO users (id, handle) VALUES ($1, $2)', [
    'exec-recruitment',
    'exec',
  ]);
}
```

- `client` is the transaction's database client: use `$1` placeholders, never string building.
- `uploadDir` is the absolute `UPLOAD_DIR`, for seeded CV files; `appToday` is `APP_TODAY`.
- `hashPassword(password, salt)` is `bcryptjs`'s `hash`, for password hashes.
- A module imports no npm package (only `node:` modules): Node resolves a bare import from the
  file's own folder, and only `server/` has `node_modules`. If a seed needs a library, the runner
  passes it in the second argument.
- Paths are relative to the module (`new URL('../../mock/data/sample-cv.pdf', import.meta.url)`),
  never to the current directory.
- `database/package.json` only sets `"type": "module"`, so Node loads these files as ES modules
  without a warning. It has no dependencies: `database/` is not an npm project.
- The data is the seed state of `docs/api/README.md`. Fictional people only.
