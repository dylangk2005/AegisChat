---
name: git-commit
description: Enforces Conventional Commits, staged diff ownership verification, and blocks committing heavy datasets, model weights (.onnx/.pth/.pt), or secrets (.env) in AegisChat. Use before every git add/commit or branch merge.
---

# AegisChat Git Commit & Hygiene Protocol

## 1. Conventional Commit Format
Use `<type>(<scope>): <imperative summary>` in English or clear concise Vietnamese without trailing period:
- **Types:** `feat`, `fix`, `docs`, `refactor`, `test`, `chore`, `build`, `style`
- **Scopes:**
  - Hải: `core`, `auth`, `room`, `trust`, `admin`, `sync`, `xai`, `retrain`, `infra`, `spec`, `ui`
  - Tâm: `vision`, `image`, `dataset`, `appeal`
  - Nam: `video`, `stream`, `timeline`
- **Examples:**
  - `feat(vision): add MobileNetV3 ONNX preprocessing and MockClassifier`
  - `feat(video): implement 2-phase I-frame and 4x4 grid motion filter`
  - `fix(auth): auto-upgrade MINOR to ADULT with Safe-by-Default shield on 18th birthday`
  - `test(trust): add JUnit 5 boundary tests for PREMOD_HOLD and media lock`

## 2. Mandatory Pre-Commit Audit
Before running `git commit`, ALWAYS stage carefully and inspect `git diff --cached --name-only`:
1. **Zone Check:** Verify every staged file belongs to your ownership zone (`Hải`, `Tâm`, or `Nam`). If a teammate's file or a locked shared file (`pom.xml`, `package.json`, `requirements.txt`, `docker-compose.yml`, `common/`, `schemas.py`, `types/`) appears unexpectedly, unstage it immediately (`git reset HEAD <file>`).
2. **Forbidden File Check:** Confirm NONE of the following are staged:
   - Secrets: `.env`, `.env.local`
   - Weights: `*.onnx`, `*.pth`, `*.pt`, `*.ckpt`, `*.safetensors`
   - Heavy media: anything under `dataset/raw/`, `dataset/processed/`, `dataset/videos/`, `dataset/demo-samples/`, or `.jpg`/`.png`/`.mp4` inside `dataset/`
   - Local artifacts: `target/`, `node_modules/`, `.venv/`, `__pycache__/`
3. **Verification Check:** Confirm the relevant check passed after your final edit (`mvn test`, `pytest`, or `npx tsc --noEmit && npm run build`).
4. **Atomic Commit & Size Discipline:**
   - Each commit must represent **one logical, self-contained change** that still compiles/builds cleanly.
   - Aim for **50–500 lines** of hand-written code per commit (soft ceiling ~1,000 lines; auto-generated files such as `package-lock.json` excluded). Check `git diff --cached --stat`; if staged changes touch multiple independent screens/modules or exceed the ceiling, split them into separate logical commits.
   - Open PRs into `dev` per L3 task or small logical slice instead of batching a full week of work into one giant PR.

## 3. Branch Workflow
- Never commit directly to `main`.
- Work on your personal branch (`feat/hai-core-xai`, `feat/tam-vision`, `feat/nam-video`) and open a PR into `dev` using `.github/PULL_REQUEST_TEMPLATE.md`.
