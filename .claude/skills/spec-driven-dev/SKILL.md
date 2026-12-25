---
name: spec-driven-dev
description: Enforces AegisChat 3-tier Spec-Driven Development workflow (L1 System -> L2 Feature -> L3 Task checklist -> Zone-scoped implementation -> Verification & L3 update). Use before starting any feature or task in AegisChat.
---

# AegisChat Spec-Driven Development Workflow

Never improvise API payloads, DB schemas, queue names, or file locations. Always follow this lifecycle gate and 4-step loop:

## Gate 0: Spec Lifecycle Check (`status` in YAML Frontmatter)
Before implementing ANY Spec in `docs/specs/`:
1. Inspect the YAML frontmatter at the top of the Spec file (`status: draft | approved | archived`).
   - **`draft`:** STOP coding. Discuss/refine the Spec until Hải approves and updates `status: approved`, `approved_by: hai`.
   - **`approved`:** Ready for implementation. Proceed to Steps 1–4.
   - **`archived`:** SKIP for active coding (historical/completed or superseded). If `superseded_by` is set, open that replacement Spec instead.
2. If a Spec file is missing YAML frontmatter, add it following `docs/specs/_TEMPLATE_L2.md` with `status: draft` before continuing.

## Step 1: Read Level 1 System Contracts (Locked Truth)
Check `docs/specs/L1-system/` to confirm immutable system contracts:
1. `01-architecture-and-ports.md` (ports, services, member boundaries, locked Java 25 LTS / Python 3.14 [or 3.11/3.12 fallback] / Node 22 LTS).
2. `02-database-polyglot.md` (PostgreSQL 10-table ERD, MongoDB schemas & indexes, Redis `SHA-256` keys, MinIO 4 buckets).
3. `03-api-rabbitmq-stomp-contract.md` (REST endpoints, RabbitMQ exchanges/queues/payloads, STOMP destinations).

## Step 2: Read Level 2 Feature Spec
Open your assigned feature spec under `docs/specs/L2-features/<member>/` (`F01`–`F05` Hải, `F06`–`F08` Tâm, `F09`–`F11` Nam) and extract:
- Goal & end-to-end flow
- Inputs / outputs & exact DTO/schema fields
- Edge cases (`MINOR` vs `ADULT`, `trust_score < 50 / < 20`, cache hit/miss, DLQ/error handling)
- Allowed file paths

## Step 3: Pick an Atomic Level 3 Task & Implement in Your Zone
1. Open `docs/specs/L3-tasks/<member>-tasks.md` (`hai-tasks.md`, `tam-tasks.md`, or `nam-tasks.md`).
2. Select one `[ ]` task, verify all target files fall inside your ownership zone in `AGENTS.md`, and implement the task along with its unit tests.
3. If working on `frontend/`, also apply the `frontend-design` skill.

## Step 4: Verify DoD & Update L3 Checklist
1. Run the task's DoD verification (`mvn test`, `pytest`, `npx tsc --noEmit && npm run build`, or `.http` / RabbitMQ smoke test).
2. Only after verification passes, mark `- [x]` in `docs/specs/L3-tasks/<member>-tasks.md`.

## Authoring New Specs (Future Features `F12+`)
1. Copy `docs/specs/_TEMPLATE_L2.md` into `docs/specs/L2-features/<hai|tam|nam>/F<next>-<slug>.md`.
2. Keep `status: draft` and `approved_by: null` until Hải verifies L1 alignment and zero folder-ownership overlap, then flips `status: approved` (`approved_by: hai`) and adds atomic tasks to `docs/specs/L3-tasks/<member>-tasks.md`.
3. Once a feature is fully implemented, verified, and merged into `main`, transition its L2 Spec to `status: archived`.
