# Self-assessment — PA#5

Submitted by:

- 24127082 — Phan Lê Anh Minh
- 24127171 — Huỳnh Thái Hoàng
- 24127211 — Hồ Phan Như Nguyệt

Total we claim: 82 / 100

| Criterion | Max | We claim | Evidence |
|---|---|---|---|
| 1. The rules file and how it changed | 15 | 13 | `AGENTS.md` is 598 words (`wc -w`): stack, the same commands as `HARNESS.md` and CI, conventions, a never list about ClubFlow (`.env`, string-built SQL, role from the body, editing a test, schema outside a migration, real student CVs, confirming a schedule for a person). Eleven commits in `git log --follow -- AGENTS.md`, from `9391a2f` (2026-10-04) to `d199bbd`; `HARNESS.md` section 4 gives each a reason. Four lines trace to incidents: build with `NODE_ENV=production` (`ee42c24`, incident 1), run the gates under Node 22 (`2190591`, incident 3), never rewrite a pushed commit (`d199bbd`, incident 7), and no lint switch-off without a written reason (`6e6f60c`, section 2). Several earlier rows trace only to team decisions or a rubric. |
| 2. Gates that run and can fail | 25 | 22 | Five gates, one command each (`HARNESS.md` sections 2 and 3): format, lint, client/mock tests, server tests, production build. `.github/workflows/ci.yml` runs the same commands on every push; no pre-commit hook. `checks/gates-final.txt` is their output in a fresh `node:22-slim` copy. Each gate went red: format `c1cb30d` (run `47478068634`), lint `25cd5e1` (run `47478179584`), build `0904eb6` (run `47478944452`), client tests run `44899550661`, server tests run `44913077259`; each turned green again. `checks/ci-runs.png` shows red and green runs from PA#4 and the final build. One `eslint-disable-next-line` and `react/prop-types: 'off'` exist, with their reasons in section 2; no test is skipped or deleted. The format, lint and build reds were made on purpose on `chore/gate-demo`, which `HARNESS.md` says; only the test gates failed on real work. |
| 3. Self-review: what the harness caught | 25 | 22 | Seven incidents in section 5, from PA#3 (two), PA#4 (four) and the final build (one), each with what the assistant produced, the check that caught it, the fix commit and the rule or the reason none was needed. Three were caught by an automated gate (CI for incident 3, the S3 test for 4, the S2 test for 5). Every commit named exists (checked with `git cat-file`). Incident 7 (final build) was stopped by git refusing a push, not by one of our gates; the fix is `b998c0d` and the rule `d199bbd`. Weakness: incident 1's fix (`517d8e5`) is bundled with other front-end fixes. |
| 4. AI-LOG.md for the whole project | 20 | 14 | One file at the root, 85 dated entries from 2026-10-04 to 2026-12-05 with Tool, Asked for, Kept, Changed, Rejected, By hand, Verified; its history has commits on 18 different days by all three members (`git log -- AI-LOG.md`). The PA#3 file we handed in is still the head of this one (compared with the PA#3 zip: only the T043 entry, from PA#4, was moved, in `c9e24ca`, text unchanged). Weaknesses: 79 lines say "Not recorded at the time"; some PA#2-era entries are thin; the OpenCode entries (T041–T049) have a consolidated record added later and prompts in `brief.md` marked as reconstructions. |
| 5. Human gates | 10 | 8 | `HARNESS.md` section 6 lists eight steps (reset a database, merge into `feature/pa4`, update `dev`, confirm a schedule, publish results, a real CV, a secret, make the repository public) with who ran each and where it is recorded. No secret in any commit (`git log --all` shows only `.env.example` files with placeholders and no connection string with a password); the CI database uses trust authentication. The work the team chose not to delegate is the product-owner questions, with a `Tool: none` entry in AI-LOG (2026-12-05) and a Rejected line in the 2026-11-21 entry. Weaknesses: that `Tool: none` entry was written on 2026-12-05, not at the time; who ran a seed on which machine is not recorded; we recorded no work kept because we did not understand it. |
| 6. Commit history of the harness | 5 | 3 | In PA#4 each rules-file change, gate and AI-LOG change is its own commit with a message that says what and why (`a397a0f`, `e46301c`, `372a56d`, `22452e6`, `db1676f`, `6e6f60c`, `2190591`, `c9e24ca`). Weaknesses: `ee42c24` (a rules-file change) sits in a commit with AI-LOG and front-end notes, and `517d8e5` carries a harness-relevant fix inside a front-end commit; several harness commits (`HARNESS.md`, `6e6f60c`, `2190591`) were made on 2026-12-05, two days before the hand-in. |

## What we did not manage

- Format, lint and build never failed on CI during real work; those three reds were produced on purpose (`chore/gate-demo`) and are labelled so.
- No pre-commit hook and no type checker.
- The harness was started late: CI and the format check date from 2026-11-21, so the first PA#2–PA#3 weeks have no gate history.
- AI-LOG has 79 "Not recorded at the time" lines, and the OpenCode prompts of T041–T049 were not saved.
- The `Tool: none` entry for the human gates was written after the fact, and section 6 records no work kept because it was not understood.
- Incident 1's fix is not in a commit of its own, and incident 7 was caught by git, not by a gate of ours.
