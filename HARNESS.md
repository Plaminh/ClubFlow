# ClubFlow — Harness and AI dossier (PA#5)

The harness is three things: the rules file the assistant reads (`AGENTS.md`, with
`client/AGENTS.md` and `server/AGENTS.md`), the gates that run without us (Prettier, ESLint,
Vitest, the production build, all in `.github/workflows/ci.yml`), and `AI-LOG.md`. This file says
what each holds, what it caught, and what we changed afterwards. Where it and the Git history
disagree, the history is right; every commit named here exists in this repository.

## 1. Team

| Member | Student ID | Parts of ClubFlow |
| --- | --- | --- |
| Phan Lê Anh Minh | 24127082 | PA#2–PA#3 React front end and QA lead; the harness (rules file, Prettier, CI); the PA#3 contract; PA#4 server skeleton and database skeleton (migrations, seed runner, error handler, `validate()`, `authenticate`/`requireRole`), S2 and S3; `BACKEND.md`, hand-in checks |
| Huỳnh Thái Hoàng | 24127171 | PA#3 HTTP mock and contract alignment; PA#4 Executive side end to end: campaigns, positions, interview setup, close applications, application review, schedule generate/edit/confirm, final results and publication (T050–T056; rules R1, R4–R7 and the results part of R8) |
| Hồ Phan Như Nguyệt | 24127211 | PA#3 UI and accessibility; PA#4 sign-in and the Applicant and Interviewer side: users and seed, login/profile, current campaign, applications, my applications, CV download, interviewer workspace, assessments, notifications, S1 regression tests (T040–T049, T04A; rules R2, R3 and the assessment part of R8) |

## 2. The gates

| Gate | What it checks | Tool | Command (repository root) | Where it runs | Commit that added it | Where it went red |
| --- | --- | --- | --- | --- | --- | --- |
| Format | Every file Prettier handles is formatted | Prettier 3.10.1 | `npm run format:check` | CI step "Format check"; by hand before a commit | `a397a0f` (script), `e46301c` (CI step) | Locally at `a397a0f`: "Code style issues found in 254 files" (AI-LOG, 2026-11-21 Step 0–1), green after `dfecaba`. On CI: run `47478068634` at `c1cb30d` (a deliberately misformatted file on the throwaway branch `chore/gate-demo`), green at `25cd5e1` |
| Lint | React, hooks and refresh rules, unused variables | ESLint 9 | `npm run lint` | CI step "Lint"; by hand | `94c6dd2`, CI step `e46301c` | Run `47478179584` at `25cd5e1` (unused variable, `no-unused-vars`), green at `f76bf48` (run `47478259008`); both on `chore/gate-demo` |
| Client and mock tests | 295 front-end tests (Vitest, React Testing Library) and 17 mock tests | Vitest | `npm test` | CI step "Tests (client, mock)"; by hand | client `9391a2f`, mock `c624603`, CI step `e46301c` | Run `44899550661` at `88fe9d6` (two `instanceof Blob` assertions failed on Node 22); fixed by `e2e1d58` |
| Server tests | 242 real-HTTP tests of R1–R8 and S1–S5 against an empty PostgreSQL 17 | Vitest, supertest | `npm test` in `server/` (also `npm run test:server` from the root) | CI step "Server tests", on a `postgres:17` service | `59b1981` (server Vitest), CI `372a56d` and `22452e6` | Run `44913077259` at `ba4df09`: the five intentionally red `auth-401` tests (committed red in `2b5dc14`), green when T041 merged (`4c85a53`, run `46440927085`) |
| Production build | The Vite bundle builds | Vite | `NODE_ENV=production npm run build` | CI step "Production build" | `e46301c` | Run `47478944452` at `0904eb6` (`UNRESOLVED_IMPORT`; format, lint and tests were green), green at `b998c0d` (run `47479159518`); `chore/gate-demo` |

There is no pre-commit hook. CI runs the same five commands on every push and pull request.
The throwaway branch `chore/gate-demo` was never merged; it exists to show that the format,
lint and build gates can fail, and its commits say so.

Things that look like weakened gates, and why they are not:

- `client/src/hooks/useServiceData.js:51` has one `eslint-disable-next-line react-hooks/exhaustive-deps`
  (since `e877ed2`, the move to `client/`). The effect depends on `requestKey`, which already
  contains `accountId` and `enabled`; the comment on the line says so.
- `eslint.config.mjs` sets `react/prop-types: 'off'` (since `94c6dd2`): the project has no
  prop-types and no TypeScript, and the rule would flag every component.
- `.prettierignore` skips `*.md`, `docs/`, `specs/`, `.specify/` and `tools/contract-check.mjs`
  (`82d8700`): prose and the contract examples must keep saying what they said, and the last file is the
  lecturer's, kept byte for byte (AI-LOG, 2026-11-21 Step 0–1, Rejected).
- Tests were changed on purpose three times, each with its reason in the commit and in AI-LOG:
  `jwt.test.js` (`03a0745`), `health.test.js` (`64caad3`), `auth.middleware.test.js` (`a04c8e5`),
  and one wrong expectation in T055 (`c816abc`). No test is skipped or deleted:
  `git grep -nE "\.(skip|only|todo)\("` finds none.

## 3. How to run them

From a fresh copy (Node 22, an empty PostgreSQL 17 database, Docker or a local install):

```sh
git clone https://github.com/Plaminh/ClubFlow.git
cd ClubFlow && git checkout final
npm ci --ignore-scripts                          # root and client/
cd server && npm ci --ignore-scripts && cp .env.example .env && cd ..
# in server/.env set DATABASE_URL (the empty database) and JWT_SECRET (a long random value);
# every other variable keeps its example value (PORT, JWT_EXPIRES_IN, UPLOAD_DIR, APP_TODAY)
```

The gate commands, one per gate:

```sh
npm run format:check
npm run lint
npm test                                          # client and mock tests
NODE_ENV=production npm run build                 # PowerShell: $env:NODE_ENV='production'; npm run build
cd server && npm test                             # offline, against the empty database in DATABASE_URL
```

Their output on the `final` commit, run in a fresh copy, is in `checks/gates-final.txt`. The
Actions page, with red and green runs from several milestones, is
https://github.com/Plaminh/ClubFlow/actions (`checks/ci-runs.png` is a capture of it).

## 4. Rules file timeline

`AGENTS.md`, one row per commit (`git log --follow -p -- AGENTS.md`).

| Date | Commit | Change | What made us change it |
| --- | --- | --- | --- |
| 2026-10-04 | `9391a2f` | File created from the framework template: stack, one `.env`, architecture layers, spec-driven steps | Project start. The template came from ChatGPT; its rules were adjusted later (AI-LOG, 2026-10-04 Initial project setup, Changed) |
| 2026-10-11 | `900fa40` | Stack made specific (Atomic Design, React Testing Library, ESLint, Speckit, Jira); API calls through the services folder | A Codex documentation pass: conventions and the Quality Gate were updated, and CI was rejected there as not needed yet (AI-LOG, 2026-10-11 PA#5 documentation, Changed and Rejected) |
| 2026-11-17 | `3648d80` | `frontend/` renamed `client/`; PA#3 delivery constraints added (contract first, relative `/api`, no hard-coded data, 44 px targets) | PA#3 rubric; the AI-LOG entry says "Extended `AGENTS.md` with PA#3 contract-first, HTTP mock-first, relative `/api` … constraints" (AI-LOG, 2026-11-17 PA#3 Phase 1 — Requirements and repository alignment; `brief.md`, Request 3) |
| 2026-11-18 | `5ba9f3e` | Spec Kit pointer to the PA#3 plan | The new Spec Kit feature `specs/002-pa3-http-integration/` written in the same step (AI-LOG, 2026-11-18 PA#3 Phase 2B/2C — API contract and independent review) |
| 2026-11-19 | `ee42c24` | Added: call only endpoints in `docs/api/`; a dated `## Changes` line for contract or mock changes; React Router and plain CSS only; **build with `NODE_ENV=production` before a hand-in** | Incident 1 below (a development bundle doubled requests) and the contract check (AI-LOG, 2026-11-19 Phases 10 and 13) |
| 2026-11-21 | `db1676f` | Server section: Node 22, Express 5, PostgreSQL 17, `pg`, no ORM; one env file `server/.env`; no fallback for secrets; the never list (`.env`, `cors()`, string-built SQL, role from the body, editing a test, install scripts, schema outside a migration, real CVs) | Team decision (AI-LOG, 2026-11-21 PA#4 Step 0–1) |
| 2026-11-21 | `c8f399a` | Spec Kit pointer to the PA#4 plan | The PA#4 spec, plan and tasks written that afternoon (AI-LOG, 2026-11-21 PA#4 Step 2 — Spec, plan and tasks with team ownership) |
| 2026-11-21 | `7995c91` | PA#3 hand-in rules replaced by the PA#4 ones | Clean-up after the move to `server/` (AI-LOG, 2026-11-21 Clean-up of leftovers) |
| 2026-12-05 | `6e6f60c` | Cut from 1507 to 536 words (layer rules stay in the two folder files); commands now match CI; added three never rules: no lint switch-off without a written reason, no confirming a schedule / publishing results / resetting a database for a person, no rewriting an earlier AI-LOG entry | Section 2 (the `eslint-disable` that had its reason only in a code comment), section 6, and the T043 entry that had landed out of order in AI-LOG (fixed in `c9e24ca`) |
| 2026-12-05 | `2190591` | Added: run the gates under Node 22 | Incident 3 below |
| 2026-12-05 | `d199bbd` | Added: never `--amend`, rebase or force-push a commit that is already pushed; undo it with a `git revert` commit and check it happened | Incident 7 below |
| 2026-12-05 | `36ce934` | Added: migrations live in `database/migrations/NNN-name.sql`, demo seeds in `database/seeds/NNN-name.js`, the runner stays in `server/src/db/`; `npm run migrate` added to the server commands | Team decision to keep the database files outside `server/` as on `pa3-finalize` (plan D13; AI-LOG, 2026-12-05 PA#4 move migrations and seeds to `database/`) |

## 5. Self-review

Seven incidents where the assistant got something wrong in ClubFlow.

| # | Milestone | What the assistant produced | Check that caught it | Fix | Rule afterwards |
| --- | --- | --- | --- | --- | --- |
| 1 | PA#3 (2026-11-19) | Reported doubled `GET /api/health` and campaign requests as a client defect. They were React StrictMode in the development bundle it had built (676 kB); one duplicate was real: the applicant portal asked for data before the session was restored, then again | Request log with timestamps in headless Chrome, then a new test in `ApplicantPortalPage.test.jsx` that sends 2 requests before the fix and 1 after | `517d8e5` (hook, page and test; bundled with other front-end fixes, which is a weakness of that commit) | `ee42c24`: build with `NODE_ENV=production` |
| 2 | PA#3 (2026-11-20) | Page tests timed out in a different place on each full run; first suspected a race in one retry test | The test gate itself, then timing the same test at 15, 8 and 4 workers: CPU-starved workers | `36500c3`: `maxWorkers: '25%'` in `client/vitest.config.js`, measurements in the comment; `testTimeout` not raised | None needed: the setting and its evidence sit in the config, and "never loosen a test" already forbade raising the timeout |
| 3 | PA#4 (2026-11-21) | Two client tests asserted `instanceof Blob`; they passed on the developer's Node 26 and failed on Node 22 in CI. Because that step failed first, the mock and server tests had never run on CI: runs #1–#16 were all red | **CI** (a gate, not reading): run `44899550661` | `e2e1d58` (tests), `ba4df09` (Actions v5), `6844266` (build before server tests) | `2190591`: run the gates under Node 22 |
| 4 | PA#4 (2026-11-21) | Kept `cors()` restricted to the dev origin | The S3 test, committed red first (`0c08d0b`): the answer still carried `Access-Control-Allow-Origin` | `359981f`: CORS and its package removed | None added: the S3 test is the gate; the never list already names `cors()` |
| 5 | PA#4 (2026-11-21) | Used `dotenv` inside `env.js` in its plan, which would load a developer's `server/.env` and make "start without `JWT_SECRET`" pass | The S2 test, committed red first (`ae60b9f`) | `03a0745`: Node's `--env-file-if-exists` in the npm scripts, one env module | None added: "no fallback for any secret" was already in `db1676f` |
| 6 | PA#4 (2026-12-02) | A T055 test expected a result the seed does not give (its own wrong guess) | Running the test against unchanged code | `c816abc`: expectation corrected in its own commit, saying so, code unchanged | None added: "never edit a test to pass — stop and say so" was met by saying so in the commit and in AI-LOG (T055 entry) |
| 7 | Final build (2026-12-05) | To undo the pushed commit `0904eb6` (the build demo on `chore/gate-demo`) it ran `git revert`, which failed quietly, then `git commit --amend`, which rewrote `0904eb6` and left the broken import in place | Git itself: the remote refused the push as a non-fast-forward (a safeguard of the remote, not one of our gates); the assistant then compared the branch with `origin/chore/gate-demo` | The branch was reset to the pushed state and reverted for real: `b998c0d` (CI run `47479159518`, green). No work was lost: nothing had been force-pushed | `d199bbd`: never amend, rebase or force-push a pushed commit |

Incident 3 is the one a gate caught and we only understood afterwards: CI had been red since its
first run (#1–#16), and the cause was a Node version difference, which is why `AGENTS.md` now says to run the gates under the CI's Node.

## 6. Human gates

Steps we did not hand to the assistant, or that cannot be undone with one command.

| Step | Why it cannot be undone with one command | Who ran it | Where that is recorded |
| --- | --- | --- | --- |
| Reset or migrate a database (`npm run seed`, and the tests, which drop the schema) | It destroys that database's data | Each member on their own or a throwaway PostgreSQL; the assistant only on throwaway containers | `server/vitest.config.js` (tests wipe their database), never rule in `AGENTS.md` (`6e6f60c`), AI-LOG 2026-12-05 entries. Who ran it on which machine is not recorded |
| Merge into `feature/pa4` | The shared branch moves for everyone | Members, through pull requests: 20 merged by `tohuu123` (16) and `24127211` (4); #41 by the assistant on Minh's explicit instruction | `gh pr list --state merged`; AI-LOG 2026-12-05 "Work the team did itself" |
| Update `dev` | Other branches start from it | Minh, once, in PA#4 Step 0–1 (fast-forward to `8f34dd0`). Since 2026-12-05 a repository ruleset, `protect-shared-branches` (active, empty bypass list), applies to the default branch `dev`: no deletion, no force-push, a pull request and the CI check `gates` are required, so a direct push is refused for anyone, the assistant included. `main` and `feature/pa4` are not covered | AI-LOG 2026-11-21 PA#4 Step 0–1; the setting itself: `gh api repos/Plaminh/ClubFlow/rules/branches/dev` (lists `deletion`, `non_fast_forward`, `pull_request`, `required_status_checks`) |
| Confirm a schedule | The campaign, applications and schedule become read-only (rule R7) | An Executive on the screen; the assistant only on seeded demo data in a throwaway database | `AGENTS.md` never list; the R7 tests; AI-LOG |
| Publish results | Applicants see them and get a notification; a published result never changes (R8) | Same | Same |
| Upload a real student's CV | Personal data would enter the database and the history | Nobody: the seed uses `mock/data/sample-cv.pdf` | `AGENTS.md` never list since `db1676f` |
| Put a secret in the repository | It stays in the history | Nobody | `git log --all` shows only `.env.example` files with placeholders and no connection string with a password; CI generates its JWT secret per run. A throwaway database password `ci-only-not-a-secret` appeared in `ci.yml` at `03a0745` for a database that exists only inside the CI run, and was replaced by trust authentication in `22452e6` |
| Make the repository public | Run results and history become visible | The team | AI-LOG 2026-11-21 "CI red since its first run" (By hand) |

Work the team chose not to delegate: the questions to the product owners (Q-01 to Q-07) were posted
by Minh himself, because scope decisions belong to the product owners and the team; the
assistant drafted and recorded them. The matching entry is `Tool: none` in AI-LOG, 2026-12-05 "Work the team
did itself", and "Rejected" in the 2026-11-21 entry "Product owner answers applied". Work kept without understanding it well:
the harness itself. Minh says the team accepted the rules file, the Prettier setup and the CI
workflow that the assistant built (`db1676f`, `a397a0f`, `e46301c`; AI-LOG, 2026-11-21 PA#4
Step 0–1, where the team agreed "after asking why") without reading them closely, and learned
what they did later. The repository shows one trace of it: the first 16 CI runs stayed red until the
assistant was asked to find out why (AI-LOG, 2026-11-21 "CI red since its first run"; incident 3).
The statement was recorded on 2026-12-05 (AI-LOG, same date, "Harness understanding"); it is
Minh's account, not something the history proves on its own.

## 7. What we would change

The gate we would set up first, on day one and before any feature, is CI running the format check,
the linter and the tests under the same Node and database versions as the grader. Ours arrived on
2026-11-21, almost seven weeks into the project; the AI-LOG entry of 2026-10-11 shows we considered CI
then and rejected it as not needed yet: the format check found 254 unformatted files the day it was added, and the first CI runs
were red for 16 runs on a test that only passed on one Node version. Every incident
above that a gate caught was caught late for that reason. We would add a pre-commit hook for the
format check and the linter so that the cheap failures never reach CI, and we would commit each
harness change (rules file, gate, AI-LOG) on its own, at the time it happens.
