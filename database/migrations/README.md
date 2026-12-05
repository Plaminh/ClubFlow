# Migrations

The database schema, as plain SQL files applied in file-name order. The runner is
`server/src/db/migrate.js`: `npm run seed` (in `server/`) applies all of them to a fresh schema;
`npm run migrate` (in `server/`) applies the ones not yet recorded in `schema_migrations`.
The file name is what `schema_migrations` records, so a file is never renamed once teammates have
applied it.

Names follow the numbers in `specs/003-pa4-express-server/tasks.md` (dependency order, not person):

```text
010-users.sql
020-campaigns.sql
030-positions.sql
...
```

Rules:

1. One file per table group; the number is taken from the table in tasks.md. Ask before using another.
2. A file that teammates have pulled is never edited. A change is a new file with the next free number.
3. No demo data here: rows go in the seed module with the same number (`database/seeds/`).
4. Data access SQL in the application stays in repositories; these files only create schema.
