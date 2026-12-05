# Self-assessment — PA#4

Submitted by:

- 24127082 — Phan Lê Anh Minh
- 24127171 — Huỳnh Thái Hoàng
- 24127211 — Hồ Phan Như Nguyệt

Total we claim: 85 / 100

| Criterion | Max | We claim | Evidence |
|---|---|---|---|
| 1. The contract, served | 15 | 14 | All 37 endpoints of `docs/api/README.md` have a route (`server/src/routes/`) and an example (`contract-check`: 37/37). Course `contract-check.mjs`, server restarted on a fresh seed before each file (2026-12-05): 85 of 85 examples answered as written, after adding `studentC` to the Demo accounts table (`BACKEND.md` section 3) and the opening requests of `05-interviewer.md` (`fe5b6c1`); before those, 69 of 76. Every contract change since PA#3 has a dated `## Changes` line committed before its code (for example `de5ed11` before `ffb5640`, `7153149` before `fb1218c`). Broken JSON, unknown fields and missing ids: `server/test/integration/api/errors.test.js` and the per-endpoint `400`/`404` tests. |
| 2. The rules R1–R8 | 15 | 14 | Tests named R1–R8 in `server/test/integration/api/` (R1 8, R2 3, R3 3, R4 5, R5 5, R6 4, R7 11, R8 33), all passing; checks in `BACKEND.md` section 5, each sent with `contract-check` on a fresh seed (2026-12-05): every check answered as written (86 examples, R1–R8, S1, S3–S5, C10, T049). R2's word and slot limits are tested under unnamed or S5 tests, not under R2. |
| 3. The whole flow on the real API | 10 | 7 | The client calls only relative `/api` paths (`client/vite.config.js` proxies to 3001) and every endpoint it calls is in the contract; `401` clears the session (`941d025`, T042). `client/dist/` is rebuilt for the hand-in; the full C1–C11 walk on the server at three widths has not been recorded yet. |
| 4. Structure, database and seed | 5 | 5 | `server/src/` split into routes, validators, middleware, controllers, services, repositories; `server/src/config/env.js` is the only module reading the environment; schema in `server/migrations/*.sql`; `npm run seed` twice gives the same rows (checked with `pg_dump` on 2026-12-05: only `schema_migrations` timestamps differ); the database is found through `DATABASE_URL` only. |
| 5. Sign-in, JWT and roles | 10 | 9 | Checked on a running server (2026-12-05): wrong password and unknown user both `401 INVALID_CREDENTIALS`; `exp - iat` = 8 h; `alg: none` token `401`; demo passwords absent from the `users` dump. `server/test/security/auth-401.test.js` (no token, other secret, `alg: none`, expired, edited payload); `server/test/integration/api/auth-profile.test.js` (role field ignored). `BACKEND.md` section 7. |
| 6. The five security flaws S1–S5 | 15 | 14 | Checked on a running server (2026-12-05): S1 `' OR '1'='1` at sign-in `401`; S3 no `Access-Control-*` header for `Origin: http://attacker.example`; S4 studentB on A01's CV `404`, no token `401`, studentA shortlisting `403`; S5 5 MB + 1 byte `413`, HTML named `cv.pdf` `400`, no file left, `../../index.js` stored as `<uuid>.pdf`, served as `application/pdf`. S2: no `.env` or connection string with a password in any commit on any branch. Tests named S1–S5 (9, 3, 2, 22, 10). |
| 7. Tests | 10 | 7 | `npm test` in a clean copy in `node:22-slim` with `--cpus=1 --memory=1g`, next to `postgres:17`, after `npm ci --ignore-scripts` and `cp .env.example .env`, on an empty database: 242 of 242 passed, offline, in 73 s (2026-12-05); no `.skip`, `.only` or `todo`. Red first for R1, R4–R8, S1–S4 (for example `f7365d3` → `ffb5640`, `9dd95b0` → `e54364d`, `adde787` → `4d8d5ce`, `b155fd7` → `4757104`, `5676609` → `fb1218c`). Not red first: R2, R3 and S5 arrived with their code in `43fd65e`, and parts of S4 and R8 in `b8de116`, `b4be0aa`, `6159ec1`, `616b861`. One test expectation was corrected in its own commit with the reason in `AI-LOG.md` (`c816abc`). |
| 8. The brief and the rules file | 5 | 4 | `AGENTS.md` records the server stack, the commands that check done, test-first order and the "Never" list (`.env`, `cors()`, string-built SQL, editing a test to pass, install-script packages). `brief.md` holds the PA#4 prompts in order, verbatim, including the 2026-11-21 kickoff prompts copied from the local session transcripts; the prompts of the cloud session of 2026-11-21 (Phases 1–3) and of the OpenCode sessions are not in it and are not reconstructed. |
| 9. AI-LOG.md | 10 | 8 | `AI-LOG.md` `## PA#4`: one entry per task with Tool, Changed and Rejected, naming what the assistant got wrong and what caught it (for example Phase 2: `cors()` restricted to the dev origin still answered `Access-Control-Allow-Origin`, caught by the S3 test; T055: a wrong R7 expectation fixed in its own commit; T046: a wrong header expectation on the first run). Some OpenCode entries are shorter on how the change was checked. |
| 10. Commit history | 5 | 3 | Contract commits before code and red test commits before code for most rules; one commit per resource or rule with descriptive messages; three authors (Plaminh, HUYNH THAI HOANG, hpnNguyet). Several features arrived as one commit with tests and code (criterion 7). |

## What we did not manage

- Tests for R2, R3 and S5 (and parts of S4 and R8) were committed together with the code that makes them pass, so they do not count as written first.
- The C1–C11 walk on the real server, at 360, 768 and 1280 px, with a restart without seeding, has not been recorded.
- `brief.md` lacks the prompts of the 2026-11-21 cloud session and of the OpenCode sessions.
