# Project Agent Rules

ClubFlow: club recruitment (campaigns, applications, interview scheduling, results). Read this
file first; layer rules are in `client/AGENTS.md` and `server/AGENTS.md`.

## Stack

- Front end (`client/`): React, Vite, React Router, plain CSS, Atomic Design
  (`atoms -> molecules -> organisms -> templates -> pages`), Vitest, React Testing Library.
- Back end (`server/`, its own npm project): Node.js 22, Express 5, PostgreSQL 17 through `pg`
  (no ORM), `jsonwebtoken`, `bcryptjs`, Multer, Zod, Vitest, supertest.
- Tooling: Prettier, ESLint, GitHub Actions, GitHub Spec Kit (`specs/`).
- Adding a framework, database, ORM, test runner or dependency needs explicit approval. A
  package with an install script is never allowed.

## Commands (the same as in `HARNESS.md` and `.github/workflows/ci.yml`)

- Root: `npm ci --ignore-scripts`, `npm run format:check`, `npm run lint`, `npm test`
  (client and mock), `npm run build`.
- `server/`: `npm ci --ignore-scripts`, `cp .env.example .env`, `npm run migrate`, `npm run seed`, `npm start`,
  `npm test`.
- Run the gates before every commit. A red gate is fixed, never silenced.
- Run them under Node 22, the version CI and the marker use (for example `npx node@22 ...`); a
  gate that is green only on a newer Node is red.

## Conventions

- One environment module, `server/src/config/env.js`; the only env file is `server/.env`,
  copied from `server/.env.example`, which lists every variable with a placeholder.
- Server layers: route -> validator/middleware -> controller -> service -> repository ->
  PostgreSQL. SQL only in repositories; request data only in `$1` placeholders.
- Database files live outside `server/`: migrations in `database/migrations/NNN-name.sql`,
  demo seeds in `database/seeds/NNN-name.js`. The runner stays in `server/src/db/`
  (`npm run migrate`, `npm run seed` in `server/`); a seed module imports no npm package, it
  gets helpers from the runner. Tests stay in `server/test/`.
- The server implements `docs/api/` as written. Change the contract first, add a dated line to
  its `## Changes`, and commit that before the code.
- Front end: API calls only through `client/src/services` and `apiClient`, relative `/api`
  paths, and only endpoints that exist in `docs/api/`.
- Every rule R1–R8 and flaw S1–S5 has a test named with its id, written first, run red and
  committed before the code that makes it pass.
- Commits are `<type>: <what and why>`, one concern per commit, on `feature/`, `fix/`,
  `docs/`, `test/` or `chore/` branches.
- Every AI-assisted task is recorded in `AI-LOG.md`, with what was changed and what rejected.

## Never

- Never commit `.env`, a real password, key or connection string.
- Never call `cors()` with no options, or answer `Access-Control-Allow-Origin: *`.
- Never build SQL with template strings or `+`; sort and filter field names come from a list.
- Never read a role from the request body; it comes from the verified token.
- Never edit, skip, loosen or delete a test, the contract or the seed to make something pass;
  stop and say so. Never switch off a lint rule or add `eslint-disable` without a written
  reason in the code and in `HARNESS.md`.
- Never change the database schema outside a migration, or rewrite a shared migration.
- Never put a real student's CV or personal data in a prompt, a test or the seed.
- Never confirm a schedule, publish results or reset a database on behalf of a person.
- Never rewrite an earlier `AI-LOG.md` entry; a correction is a new dated entry.
- Never `--amend`, rebase or force-push a commit that is already pushed; undo it with a new
  `git revert` commit and check that the revert really happened (`git log -1`) before committing.

## Done means

The spec and tasks agree with the change, the gates above pass, no unrelated file changed, and
a team member has read and can explain the diff.

<!-- SPECKIT START -->
For additional context about technologies to be used, project structure,
shell commands, and other important information, read the current plan
at specs/003-pa4-express-server/plan.md
<!-- SPECKIT END -->
