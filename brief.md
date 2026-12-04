# ClubFlow PA#4 Assistant Brief

This file holds what the team actually gave the assistants for PA#4 (the Express server), pasted in order. It replaces the PA#3 brief, which stays in the Git history (commit `9bf921a` and earlier). The prompts that every PA#4 request runs under are the rules file `AGENTS.md` (server stack, the "Never" list, test-first order, the commands that check *done*) and `specs/003-pa4-express-server/` (spec, plan, tasks); the PA#4 rubric and `docs/api/` are handed over as constraints.

## Record Policy

- **Exact prompt (verbatim)** means the prompt text is reproduced from the conversation. Wording, spelling, and structure are preserved.
- **Summary (non-verbatim)** is a labeled navigation aid and is not a substitute for the exact prompt.
- Prompts written in Vietnamese are kept verbatim and followed by an **English translation (non-verbatim)**.
- Missing or unavailable prompts are not reconstructed.

## PA#4


## 2026-11-28 - PA#4 T050 (issue #13) - Request 1 - Implement the issue brief

**Record type:** Exact prompt. The file it names is the team's own Vietnamese brief for issue #13 (kept in `internal_notes/`, which git ignores); it is summarised, not reproduced.

**Summary (non-verbatim):** Read `issue-13.md` and implement it. The brief asks for: contract first (`docs/api/07-campaign-management.md`: opening requests, PA#4 seed example, draft date order); migrations `020`, `030` and their seeds; `GET`/`POST`/`PATCH /api/campaigns…`, `DELETE …/positions/{id}` and `POST …/publish` (R1) in the skeleton's layers; R1 tests committed red before the code; the C3 check; and the issue's "Done when" list. It says to ask the team before deciding its open points. Asked through the assistant's question form, the team chose: PR 1 now and the "publish succeeds" test in PR 2 after migration `040`; slots computed per hour of the window; a published campaign active from `opensOn` through `interviewDate`; local commits only.

**Exact prompt (verbatim):**

`````text
Read the issue-13.md and implement it.
`````

## 2026-11-28 - PA#4 T050 (issue #13) - Request 2 - Suggest the open decisions from the requirements

**Record type:** Exact prompt.

**Summary (non-verbatim):** Before answering the last two questions (which dates make a campaign "active", and how far to go with git), read `docs/requirements` and suggest the decisions.

**Exact prompt (verbatim):**

`````text
Read docs/requirements clarify and suggest for me the decisions.
`````

## 2026-11-28 - PA#4 T050 (issue #13) - Request 3 - Check the "Done when" list

**Record type:** Exact prompt.

**Summary (non-verbatim):** Check the work against the issue's "Done when" list and say what is left.

**Exact prompt (verbatim):**

`````text
Does this satisfied the "done means". What is left back.
`````

## 2026-11-28 - PA#4 T050 (issue #13) - Request 4 - Write BACKEND.md and check again

**Record type:** Exact prompt.

**Summary (non-verbatim):** For "Done when" item 7, write `BACKEND.md` with this issue's rows. For item 6, count `npm test` for this issue's scope only. Then check again whether the issue is complete.

**Exact prompt (verbatim):**

`````text
  #7 (Done means) Write a BACKEND.md and noted in that
  6. npm test cover the scope for this issue, not all. 
Then verify again this issue complete?
`````

## 2026-11-28 - PA#4 T050 (issue #13) - Request 5 - Explain "one publish that succeeds"

**Record type:** Exact prompt.

**Summary (non-verbatim):** Explain what the issue means by "one publish that succeeds", without adding an `AI-LOG.md` entry for this question.

**Exact prompt (verbatim):**

`````text
What is "one publish that succeeds", no log AI on this.
`````

## 2026-11-28 - PA#4 T050 (issue #13) - Request 6 - Next steps

**Record type:** Exact prompt.

**Summary (non-verbatim):** Say what to do next.

**Exact prompt (verbatim):**

`````text
What to do next
`````

## 2026-11-28 - PA#4 T050 (issue #13) - Request 7 - Close out PR 1

**Record type:** Exact prompt.

**Summary (non-verbatim):** Save this session's prompts in `brief.md`, then push the branch and open PR 1 into `feature/pa4`.

**Exact prompt (verbatim):**

`````text
Close out PR1 and save this prompt into brief.
`````

## 2026-11-28 - PA#4 T052 (issue #15) - Request 1 - Implement the issue brief

**Record type:** Delegated prompt (written by the coordinating assistant for a subagent, not typed by the team); summarised, not reproduced.

**Summary (non-verbatim):** Implement issue #15 (T052, close applications early) in the `ClubFlow-t052` worktree, stacked on the T050 branch, from the team's Vietnamese brief in `internal_notes/issue-15.md`. Read the issue, the docs, the rubric and the T050 code first. Follow the planner's recommendation for each open point of the brief only where it is reversible, and mark it provisional in the brief. Commit order: tests first and seen failing, then the code, then the docs (`BACKEND.md`, `AI-LOG.md`, `brief.md`, `tasks.md`). Do not push, open a PR or comment on GitHub; stage files by name only; do not edit tests, the contract or the seed to make something pass.

## 2026-11-30 - PA#4 T013 for T053, T054, T056 (issues #16, #17, #19) - Request 1 - Contract first for 03, 04 and 06 results

**Record type:** Delegated prompt (written by the coordinating assistant for a subagent, not typed by the team); summarised, not reproduced.

**Summary (non-verbatim):** Write the open "contract first" part of T013 for `docs/api/04-scheduling.md` (issue #17, T054), `docs/api/03-review-files.md` (issue #16, T053) and the results part of `docs/api/06-results-notifications.md` (issue #19, T056; do not touch the notifications part). Docs only. Branch `docs/t053-t054-t056-contracts` from `origin/feature/pa4`. Read `AGENTS.md`, the PA#4 spec, plan and tasks (T013, FR-18, FR-13, FR-05, FR-10), `docs/api/README.md`, 02 and 07 (copy their opening-request style), issues #13, #16, #17, #19, the decisions file and the PA#4 rubric (R4-R8). Per file: the opening requests that create the stated starting state on a fresh seed; example rows that are exactly the server's answer after them, with the 04 draft computed by hand with the R5 first-fit order and the R6 conflict check (hand computation in the report, not the contract); a dated `## Changes` line. Never loosen or remove a rule, status or error code, never invent endpoints, stop and list any contradiction in the seed data. Keep the contract-check format; server times stay `"…"`. One `docs:` commit per file with no co-author line, then this entry and the AI-LOG entry in a final `docs:` commit. Run `format:check` and `lint` at the root. Do not push or open a PR.
## 2026-11-30 - PA#4 T051 (issue #14) and T050 PR 2 (issue #13) - Request 1 - Implement the brief

**Record type:** Delegated prompt (written by the coordinating assistant for a subagent, not typed by the team); summarised, not reproduced.

**Summary (non-verbatim):** Implement T051 (issue #14) and PR 2 of T050 (issue #13) on a new branch `feature/t051-interview-setup` from `origin/feature/pa4`, after reading `AGENTS.md`, `tasks.md`, `plan.md`, issues #1, #13, #14 and PR #20. Scope: migration `040` and its seed as in `docs/api/07-campaign-management.md` and the seed state of `docs/api/README.md`; `PATCH …/interview-setup` exactly as the contract describes; `GET /api/campaigns/{id}` with the real setup; R1 publish using the saved setup and the publish-success `it.todo` turned into a test; C3 on the real server, changing the client only if needed. The setup lock needs applications (T044): an `it.todo`, a `shortcut:` comment and a `BACKEND.md` "Not done" row. Rules: tests committed red first, contract changes in their own `docs:` commit before the code, never edit, skip or loosen a test, contract line or seed value, no new dependencies, no co-author line, no push or PR. Finish the "Done when" list (`BACKEND.md`, `AI-LOG.md`, this file, `tasks.md`) and report the commits, the red run and the checks.

## 2026-12-02 - PA#4 T055 (issue #18) - Request 1 - Implement the issue, test instructions, close

**Record type:** Exact prompt (Vietnamese), translated.

**Summary (non-verbatim):** Read issue T055 C9 on GitHub and start. Create a separate branch for T055 C9 for the pull request, before the PR let me review. Also give detailed instructions for testing the output. After it is done, mark it done and close it on GitHub.

**Exact prompt (verbatim):**

`````text
Đọc issues T055 C9 trên Github và bắt đầu làm. Tạo branch T055 C9 riêng để PR (Trước khi PR để tôi review). Ngoài ra hướng dẫn chi tiết cho tôi cách test đầu ra của bạn. Sau khi hoàn thành thì đánh done và close trên github.
`````

## 2026-12-02 - PA#4 T055 (issue #18) - Request 2 - Branch from feature/pa4, remove the worktree

**Record type:** Exact prompt (Vietnamese), translated.

**Summary (non-verbatim):** Same request as Request 1, repeated after the first attempt was stopped: the branch must grow from `feature/pa4`, the PR comes after review, and the worktree the assistant had just created must be deleted.

**Exact prompt (verbatim):**

`````text
Đọc issues T055 C9 trên Github và bắt đầu làm. Tạo branch T055 C9 riêng mọc từ feature/pa4 để PR vào (Trước khi PR để tôi review). Ngoài ra hướng dẫn chi tiết cho tôi cách test đầu ra của bạn. Sau khi hoàn thành thì đánh done và close trên github. 

Xóa worktree riêng bạn mới tạo.
`````


## 2026-12-05 - PA#4 hand-in check - Request 1 - Which branches have commits feature/pa4 lacks

**Tool:** Claude Code (Claude Sonnet 5.5, then Claude Opus 5.5).

**Exact prompt (verbatim):**

```text
kiểm tra xem nhánh nào đang có các commitr trước feature/pa4
```

**English translation (non-verbatim):** Check which branches have commits ahead of feature/pa4.

## 2026-12-05 - PA#4 hand-in check - Request 2 - Pull origin/feature/pa4

**Exact prompt (verbatim):**

```text
vậy pull từ origin/feature/pa4 là đc đk
```

**English translation (non-verbatim):** So pulling from origin/feature/pa4 is fine, right?

## 2026-12-05 - PA#4 hand-in check - Request 3 - Check the repository against the PA#4 documents

**Record type:** Exact prompt. The four attachments were the lecturer's `ClubFlow-final-project-brief.pdf`, `PA4-rubric-express-back-end.pdf`, `contract-check.mjs` and its `README.md`; the pasted text is the lecturer's PA#4 announcement.

**Exact prompt (verbatim):**

```text
@ClubFlow-final-project-brief.pdf @contract-check.mjs @PA4-rubric-express-back-end.pdf @contract-check-README.md đọc  các file yêu cầu của Pa4 và check xem hiện tại đã đủ chưa?

Project milestone, teams of up to 3 (your PA#1 team), 7% of the course, 100 points. The rubric is attached — read it before you start; for PA#4 it is the brief.

Build the Express server behind ClubFlow in server/: it implements the contract your team wrote in docs/api/ for PA#3, keeps its data in a database reached only through DATABASE_URL (PostgreSQL by default, MongoDB allowed), signs users in with JWT, takes CV uploads (stored in the folder named by UPLOAD_DIR or in a private bucket of an object store with the S3 API, such as Cloudflare R2), and enforces the rules of the ClubFlow brief on the server, so that a request sent around your front end gets the same answer as a click inside it. Your PA#3 front end then runs on this server instead of the mock. Sessions 8, 9 and 10 cover the spec, tests written first, uploads, JWT and the five security flaws S1–S5 that the rubric sends to your server.

contract-check.mjs and its README are attached again: it is the tool we run against your server. Before you hand in, run what we run from a clean copy, as the Notes at the end of the rubric say.

Use your assistant. You are scored on what the server answers when we send it requests, what your tests prove, what you told the assistant, and how you checked what it wrote.

Hand in by Monday, December 7, 2026, 22:00: ONE zip per team, submitted by one member from their <StudentID>@student.hcmus.edu.vn account, of the repository folder including its hidden .git folder and client/dist/, without node_modules/, server/.env or uploaded files, named <StudentID1>-<StudentID2>-<StudentID3>_<self-assessed total>.zip with IDs in ascending order (e.g. 24127001-24127042-24127117_75.zip), containing BACKEND.md, brief.md, AI-LOG.md and SELF_ASSESSMENT_REPORT.md for PA#4. If you store uploads in an object store, also attach marking.env beside the zip, never in git, with the bucket's credentials under the variable names in .env.example. Late: under 2 hours −20%, 2–24 hours −50%, after 24 hours not accepted.
```

**English translation of the first line (non-verbatim):** Read the PA#4 requirement files and check whether the repository is complete now.

## 2026-12-05 - PA#4 hand-in check - Request 4 - Fix every missing item on a separate branch

**Exact prompt (verbatim):**

```text
bắt đầu sửa hết các mục còn thiếu đi, sửa trên 1 nhánh khác hợp lý
```

**English translation (non-verbatim):** Start fixing every missing item, on a sensible separate branch.

Follow-ups during the same request, verbatim: `sửa luôn, chưa cần test` (fix it now, no need to run the tests yet) and `sửa lẹ,  đi, ko cần làm nhiều thứ` (fix it quickly, do not do too many things).
