---
name: code-comment
description: Enforces AegisChat documentation and commenting rules: explain WHY, security invariants, and AI mathematical formulas instead of restating code; require Javadoc, Google Docstrings, and TSDoc. Use whenever writing or refactoring Java, Python, or TypeScript code.
---

# AegisChat Code Comment & Documentation Rules

## 1. Core Principle: Explain WHY, Invariants, and Math — NEVER What
- **Forbidden (redundant noise):**
  - `// increment counter by 1`
  - `# convert image to RGB`
  - `// return user dto`
- **Required (high-signal comments):**
  - **Security & Business Invariants:** Why `mediaUrl` MUST be nulled for `MINOR` or `BLOCKED`, why `SHA-256` is used instead of `dHash` for clean-image cache (to prevent adversarial hash-collision bypass), why `personal_shield` defaults to `ON` on `MINOR -> ADULT` upgrade (*Safe by Default*).
  - **AI Formulas & Thresholds:** Document exact equations and parameter rationale directly above or inside docstrings:
    - Dynamic Threshold: $\theta_{\text{blur}}, \theta_{\text{block}}$ adjustments by `trust_score` and `personal_shield`.
    - Uncertainty Metrics: Shannon Entropy $H(p) = -\sum p_i \log p_i$ and Safe-vs-Violent Margin $|P_{\text{Safe}} - \max_{c \in \mathcal{C}_{\text{viol}}} P_c|$ (evaluated when $P_{\text{Safe}} \ge 0.20$).
    - Video Optimization: 2-phase Coarse-to-Fine (`I-frame` + `4×4` Grid Motion Diff -> mini-batch ONNX + Zoom-in `3–4 fps`), Temporal Sliding Window ($W = 3$), Early Stopping.
    - Live Head-Retrain: Backbone Freezing + Experience Replay (`70%` new curated samples + `30%` replay buffer to prevent catastrophic forgetting).

## 2. Practical 3-Tier Flow & Language-Specific Format (Readable & Maintainable)
Concise Vietnamese comments are encouraged when they make multi-step cross-service flows and security gates clear to the whole team:
- **Tier 1 — Class Header (Javadoc / Module Docstring / File Header):** State the component's role, feature code, cross-system pipeline flow, and mandatory security invariants.
- **Tier 2 — Business Method Header:** State what the method does, side effects (PostgreSQL/MongoDB/MinIO/Redis/RabbitMQ/STOMP), and exception conditions (`400/403/409`). Skip trivial getters/setters/mappers.
- **Tier 3 — Step Markers & Safety Tags inside multi-step functions (>20 lines):**
  - Prefix pipeline stages with `[Bước 1]`, `[Bước 2]`... for fast flow inspection.
  - Mark critical guards explicitly with **`[SECURITY]`**, **`[IDEMPOTENT]`**, or **`[TEMP-CLEANUP]`** so maintainers never accidentally remove or reorder them.
- **Java 25 LTS (`backend/`):** Use **Javadoc** (`/** ... */`) on all public classes, interfaces, `@Service` methods, and security filters/utilities. Document `@param`, `@return`, `@throws`, and security invariants.
- **Python 3.14 (`ai-service/`):** Use **Google-style Docstrings** on all modules, classes, and functions (`Args:`, `Returns:`, `Raises:`, plus `Notes:` for math formulas and tensor shapes).
- **TypeScript (`frontend/`):** Use **TSDoc / JSDoc** (`/** ... */`) on exported types, component prop interfaces, hooks, and helper functions (especially `MINOR` vs `ADULT` display state resolvers).

## 3. Comment Preservation
- Preserve existing accurate docstrings/comments unrelated to your edit; update docstrings whenever behavior, formulas, or contracts change.
