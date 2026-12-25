# AegisChat — Backend Java Agent Rules (`backend/`)

> Kế thừa toàn bộ quy tắc tại `../AGENTS.md`. File này khóa chi tiết kỹ thuật cho **Java 25 LTS + Spring Boot 4.2.0**.

## 1. Stack & Cấu hình Chuẩn
- **Runtime:** Java 25 LTS (`25.0.4+`), Maven `3.9+`, **Spring Boot `4.2.0`** (Spring Framework 7, Hibernate 7, Jackson 3), cổng `8088`.
- **Polyglot Persistence:**
  - PostgreSQL (`15432`) via Spring Data JPA cho dữ liệu ACID: `users`, `friendships`, `chat_rooms`, `room_members`, `trust_score_logs`, `moderation_tickets`, `training_samples`, `ai_global_configs`, `model_versions`, `audit_logs`.
  - MongoDB (`17017`) via Spring Data MongoDB cho `chat_messages`, `video_analysis`, `ai_metadata`.
  - Redis (`16379`) cho cache `SHA-256` media, online presence, session.
  - MinIO (`19000`) cấp presigned URL có thời hạn ngắn.
  - RabbitMQ (`25672`) giao tiếp bất đồng bộ với `ai-service` và `db.sync.queue`.

## 2. Quy chuẩn Bắt buộc Spring Boot 4 (`4.2.0`)
- **Starters:** Dùng `spring-boot-starter-webmvc` (thay `spring-boot-starter-web`) và `spring-boot-starter-webmvc-test` cho `@WebMvcTest`.
- **Jackson 3:** Dùng `tools.jackson.databind.*` (`ObjectMapper`, `JsonMapper`, `JsonNode`, `JsonMapperBuilderCustomizer`) — **CẤM** import `com.fasterxml.jackson.databind.*`. Các annotation (`@JsonProperty`, `@JsonIgnore`, `@JsonInclude`) **vẫn giữ** package `com.fasterxml.jackson.annotation.*`.
- **MongoDB Properties:** Trong `application.yml` dùng prefix **`spring.mongodb.*`** (VD: `spring.mongodb.uri`) thay cho `spring.data.mongodb.*`.
- **Unit / Slice Test:** Dùng **`@MockitoBean`** / **`@MockitoSpyBean`** (`org.springframework.test.context.bean.override.mockito.*`) trực tiếp trên class test; **CẤM** dùng `@MockBean` / `@SpyBean` (đã bị xóa trong Spring Boot 4).

## 3. Kiến trúc & Quy tắc Bảo mật Bắt buộc
- **Phân tầng nghiêm ngặt:** `Controller` (nhận/validate DTO) → `Service` (nghiệp vụ & giao dịch) → `Repository` (truy vấn DB). Cấm viết logic nghiệp vụ hoặc SQL phức tạp trong Controller.
- **Bất biến Bảo vệ `MINOR` & `BLOCKED` (CRITICAL):**
  - Mọi API/STOMP trả tin nhắn cho người dùng **`MINOR`** (`account_type == MINOR`): chỉ trả `SAFE`; các bản ghi `PENDING`, `BLURRED`, `BLOCKED`, `PREMOD_HOLD` bắt buộc ép `mediaUrl = null`, `gradcamUrl = null` từ tầng Service trước khi serialize JSON.
  - Mọi bản ghi trạng thái **`BLOCKED`**: ép `mediaUrl = null` đối với tất cả `USER` (kể cả `ADULT` đã tắt `personal_shield = OFF`). Chỉ `ADMIN` và `SUPER_ADMIN` mới được xem link gốc/Grad-CAM trên hàng chờ kiểm duyệt.
- **Phân loại tuổi tự động:** Tính tuổi từ `date_of_birth`; tự nâng `MINOR` → `ADULT` (`personal_shield = ON`) khi đủ 18 tuổi lúc login và trong job `@Scheduled(cron = "0 0 0 * * *")`.
- **RBAC:** Bảo vệ mọi endpoint bằng `@PreAuthorize` hoặc SecurityFilterChain khớp 3 role `USER`, `ADMIN`, `SUPER_ADMIN` (đặc biệt audit log cho hành động Admin/Super Admin).

## 4. Phân vùng Sở hữu trong `backend/`
- **Hải:** `pom.xml`, `src/main/resources/application.yml`, `config/`, `common/`, `auth/`, `friend/`, `room/`, `trust/`, `admin/`, `sync/`.
- **Tâm:** `src/main/java/com/aegischat/media/image/` (Controller, Service, SHA-256 cache lookup, AppealController) & test tương ứng trong `src/test/java/com/aegischat/media/image/`.
- **Nam:** `src/main/java/com/aegischat/media/video/` (Controller, Service, StreamController) & test tương ứng trong `src/test/java/com/aegischat/media/video/`.

## 5. Chất lượng Code & Unit Test
- **Chất lượng Code & Unit Test**
- **Lombok & MapStruct:** Dùng `@Getter`, `@Setter`, `@NoArgsConstructor`, `@AllArgsConstructor`, `@Builder` (`@Builder.Default` cho field khởi tạo sẵn) trên `@Entity` / `@Document` (CẤM `@Data` trên JPA `@Entity`). Dùng `@RequiredArgsConstructor` + `@Slf4j` cho bean chuẩn; giữ constructor tường minh khi có `@Value` hoặc test `Clock`. Đặt mapper MapStruct (`@Mapper(componentModel = "spring")`) trong `common/mapper/` chỉ cho mapping thuần Entity ↔ DTO; KHÔNG đưa logic lọc `MINOR`/`BLOCKED` trong `MediaAccessFilterService` vào MapStruct.
- **Comment 3 tầng dễ kiểm soát (tiếng Việt ngắn gọn):** Javadoc đầu class (vai trò + luồng + bất biến), Javadoc đầu method nghiệp vụ (mục đích + side effect DB/Queue/STOMP + lỗi `400/403/409`), và `[Bước 1]`, `[Bước 2]`... kèm tag `[SECURITY]` / `[IDEMPOTENT]` trong các hàm luồng dài.
- Dùng **JUnit 5 + Mockito** (`src/test/java/...`) phủ các logic quan trọng (tính tuổi `MINOR`/`ADULT`, `TrustScoreService`, lọc `mediaUrl = null`, cache hit/miss).
- Trước khi commit, bắt buộc chạy `mvn test` tại `backend/` và xác nhận toàn bộ test pass.
