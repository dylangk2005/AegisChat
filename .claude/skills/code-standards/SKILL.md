---
name: code-standards
description: Enforces AegisChat v2.1 layered architecture, explicit error handling, zero third-party AI APIs, strict Hải/Tâm/Nam folder ownership, and required unit tests (JUnit 5, pytest, TypeScript build). Use whenever writing or reviewing Java, Python, or TypeScript code.
---

# AegisChat Code Standards

Apply these standards to every change in `backend/`, `ai-service/`, and `frontend/`.

## 1. Strict Folder Ownership ("Đất ai nấy cày")
Before creating or modifying any file, verify the target path belongs to the current member's zone defined in root `AGENTS.md`:
- **Hải:** `config/`, `common/`, `auth/`, `room/`, `trust/`, `admin/`, `sync/`, `core/`, `xai/`, `retrain/`, `ui/`, `types/`, `services/`, `pages/`, `components/admin/`, plus shared manifests (`pom.xml`, `requirements.txt`, `package.json`, `application.yml`, `schemas.py`, `main.py`).
- **Tâm:** `ai-service/vision/`, `backend/.../media/image/`, `frontend/src/components/chat/image/`, `dataset/`.
- **Nam:** `ai-service/video/`, `backend/.../media/video/`, `frontend/src/components/chat/video/`.
- **Rule:** If a task requires changing a shared file outside your zone, STOP and ask Hải to update the shared contract first.

## 2. Layered Architecture & Clean Code
- **Java 25 LTS + Spring Boot 4.2.0 (`backend/`):**
  - Use Spring Boot 4 conventions: `spring-boot-starter-webmvc` (and `spring-boot-starter-webmvc-test`), Jackson 3 `tools.jackson.databind.*` (keep annotations in `com.fasterxml.jackson.annotation.*`), `spring.mongodb.*` properties, and `@MockitoBean` (`org.springframework.test.context.bean.override.mockito.MockitoBean`, never `@MockBean`).
  - **Lombok:** Use `@Getter`, `@Setter`, `@NoArgsConstructor`, `@AllArgsConstructor`, `@Builder` (`@Builder.Default` on initialized fields) on JPA `@Entity` and Mongo `@Document`; FORBID `@Data` on JPA `@Entity`. Use `@RequiredArgsConstructor` and `@Slf4j` on Spring services/controllers without `@Value` or overloaded test constructors.
  - **MapStruct:** Configure `<annotationProcessorPaths>` in exact order `lombok` -> `lombok-mapstruct-binding` -> `mapstruct-processor` for JDK 25 compatibility. Put pure Entity <-> DTO mappers (`@Mapper(componentModel = "spring")`) in `common/mapper/`. FORBID hiding `MINOR`/`BLOCKED` media redaction logic inside MapStruct (`MediaAccessFilterService` must remain explicit Java code).
  - Strictly `Controller -> Service -> Repository`. Controllers only validate request DTOs and map HTTP/STOMP responses. Business rules (`MINOR` filtering, `trust_score`, caching, state transitions) live in `@Service`.
  - Always enforce `mediaUrl = null` and `gradcamUrl = null` on the server for `MINOR` non-`SAFE` items and all `BLOCKED` items.
  - Never swallow exceptions (`catch (Exception e) {}`). Throw domain exceptions handled by the global `@RestControllerAdvice` or log structured error context and send to RabbitMQ DLQ when appropriate.
- **Python 3.14 (`ai-service/`):**
  - Inherit `BaseModerationPlugin` for any moderation processor (`ImagePlugin`, `VideoPlugin`, etc.).
  - Never call external third-party moderation APIs (OpenAI, Gemini, Sightengine, AWS Rekognition, etc.). All inference runs locally via ONNX Runtime / PyTorch CPU (or `MockClassifier` in `mock` mode).
  - Redis media cache MUST key exclusively on `SHA-256` of raw bytes; never use perceptual hashes (`dHash`/`pHash`) as a clean-media cache key.
  - Maintain explicit type annotations and Pydantic schema validation matching `schemas.py`.
- **React + TypeScript (`frontend/`):**
  - TypeScript `strict: true`; `any` is forbidden.
  - Keep API/STOMP calls inside `src/services/`, state/logic cleanly separated from presentational components, and enforce `MINOR` vs `ADULT` rendering invariants.

## 3. Unit Testing & Verification Gate
Every code change must include or update focused unit tests and pass the stack verification before commit:
- **Java:** JUnit 5 + Mockito (`mvn test`) covering domain invariants (`MINOR`/`ADULT`, `trust_score` thresholds, `mediaUrl` redaction).
- **Python:** `pytest` inside `.venv` covering plugin outputs, `dynamic_threshold`, `motion_filter`, `temporal_agg`, and `MockClassifier`.
- **Frontend:** `npx tsc --noEmit` and `npm run build` with zero errors.
