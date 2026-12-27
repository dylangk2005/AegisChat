package com.aegischat.sync;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.when;
import static org.mockito.Mockito.verify;

import com.aegischat.common.document.ChatMessageDocument;
import com.aegischat.common.dto.ChatMessageViewDto;
import com.aegischat.common.entity.UserEntity;
import com.aegischat.common.enums.AccountType;
import com.aegischat.common.enums.MessageType;
import com.aegischat.common.enums.ModerationStatus;
import com.aegischat.common.enums.Role;
import io.minio.GetPresignedObjectUrlArgs;
import io.minio.MinioClient;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

@ExtendWith(MockitoExtension.class)
class MediaAccessFilterServiceTest {

    @Mock
    private MinioClient minioClient;

    private MediaAccessFilterService filterService;

    @BeforeEach
    void setUp() {
        filterService = new MediaAccessFilterService(minioClient, "raw-media", "gradcam-heatmaps");
    }

    private ChatMessageDocument sampleDoc(ModerationStatus status) {
        ChatMessageDocument doc = new ChatMessageDocument();
        doc.setId("msg-1");
        doc.setRoomId(UUID.randomUUID().toString());
        doc.setSenderId(UUID.randomUUID().toString());
        doc.setMessageType(MessageType.IMAGE);
        doc.setModerationStatus(status);
        doc.setMediaPayload(Map.of("raw_object_key", "raw-media/2026/06/15/msg-1.jpg"));
        doc.setAiMetadata(Map.of(
                "predicted_class", "Blood_Gore",
                "explainability", Map.of("gradcam_object_key", "gradcam-heatmaps/2026/06/15/msg-1.png")
        ));
        return doc;
    }

    private UserEntity viewer(AccountType type, Role role) {
        UserEntity u = new UserEntity();
        u.setId(UUID.randomUUID());
        u.setAccountType(type);
        u.setRole(role);
        return u;
    }

    @Test
    void minorReceivesNullMediaUrlOnBlurredPendingAndBlocked() {
        UserEntity minor = viewer(AccountType.MINOR, Role.USER);

        assertNull(filterService.toClientView(sampleDoc(ModerationStatus.BLURRED), minor).mediaUrl());
        assertNull(filterService.toClientView(sampleDoc(ModerationStatus.PENDING), minor).mediaUrl());
        assertNull(filterService.toClientView(sampleDoc(ModerationStatus.BLOCKED), minor).mediaUrl());
    }

    @Test
    void adultReceivesUrlOnSafeAndBlurredButNullOnBlocked() throws Exception {
        when(minioClient.getPresignedObjectUrl(any(GetPresignedObjectUrlArgs.class)))
                .thenReturn("http://localhost:19000/raw-media/signed.jpg");

        UserEntity adult = viewer(AccountType.ADULT, Role.USER);

        ChatMessageViewDto safeView = filterService.toClientView(sampleDoc(ModerationStatus.SAFE), adult);
        ChatMessageViewDto blurredView = filterService.toClientView(sampleDoc(ModerationStatus.BLURRED), adult);
        ChatMessageViewDto blockedView = filterService.toClientView(sampleDoc(ModerationStatus.BLOCKED), adult);

        assertNotNull(safeView.mediaUrl());
        assertNotNull(blurredView.mediaUrl());
        assertNotNull(blurredView.friendlyReason());
        assertNull(blurredView.aiMetadata());
        assertNull(blockedView.mediaUrl());
    }

    @Test
    @SuppressWarnings("unchecked")
    void adminReceivesPresignedSegmentUrlsInVideoAnalysis() throws Exception {
        when(minioClient.getPresignedObjectUrl(any(GetPresignedObjectUrlArgs.class)))
                .thenReturn("http://localhost:19000/signed/item.webp");

        ChatMessageDocument doc = sampleDoc(ModerationStatus.BLURRED);
        doc.setMessageType(MessageType.VIDEO);
        doc.setAiMetadata(Map.of(
                "predicted_class", "Fighting_Assault",
                "explainability", Map.of("gradcam_object_key", "msg_cam.webp"),
                "video_analysis", Map.of(
                        "violated_segments", List.of(Map.of(
                                "start_sec", 3.0,
                                "end_sec", 5.0,
                                "max_score", 0.64,
                                "predicted_class", "Fighting_Assault",
                                "evidence_frame_key", "msg_seg0_t4.webp",
                                "gradcam_key", "msg_seg0_t4_cam.webp"
                        ))
                )
        ));

        UserEntity admin = viewer(AccountType.ADULT, Role.ADMIN);
        ChatMessageViewDto adminView = filterService.toClientView(doc, admin);
        assertNotNull(adminView.aiMetadata());
        Map<String, Object> va = (Map<String, Object>) adminView.aiMetadata().get("video_analysis");
        List<Map<String, Object>> segs = (List<Map<String, Object>>) va.get("violated_segments");
        assertEquals(1, segs.size());
        assertEquals("http://localhost:19000/signed/item.webp", segs.get(0).get("gradcam_url"));
        assertEquals("http://localhost:19000/signed/item.webp", segs.get(0).get("evidence_frame_url"));
    }

    @Test
    void presignDownloadUrlEnforcesPolicyAndAddsAttachmentHeader() throws Exception {
        when(minioClient.getPresignedObjectUrl(any(GetPresignedObjectUrlArgs.class)))
                .thenReturn("http://localhost:19000/raw-media/msg-1.jpg?response-content-disposition=attachment");

        UserEntity adult = viewer(AccountType.ADULT, Role.USER);
        UserEntity minor = viewer(AccountType.MINOR, Role.USER);

        // Blocked / Pending / Minor+Blurred must be rejected
        assertTrue(filterService.presignDownloadUrl(sampleDoc(ModerationStatus.BLOCKED), adult).isEmpty());
        assertTrue(filterService.presignDownloadUrl(sampleDoc(ModerationStatus.OVERRIDDEN_BLOCKED), adult).isEmpty());
        assertTrue(filterService.presignDownloadUrl(sampleDoc(ModerationStatus.PENDING), adult).isEmpty());
        assertTrue(filterService.presignDownloadUrl(sampleDoc(ModerationStatus.BLURRED), minor).isEmpty());

        // Adult on SAFE gets attachment disposition + sanitized filename
        ChatMessageDocument doc = sampleDoc(ModerationStatus.SAFE);
        doc.setMediaPayload(Map.of(
                "raw_object_key", "raw-media/2026/06/15/msg-1.jpg",
                "original_filename", "anh \"dep\";.jpg"
        ));
        var linkOpt = filterService.presignDownloadUrl(doc, adult);
        assertTrue(linkOpt.isPresent());
        assertEquals("anh__dep__.jpg", linkOpt.get().fileName());
        assertTrue(linkOpt.get().downloadUrl().contains("response-content-disposition=attachment"));

        ArgumentCaptor<GetPresignedObjectUrlArgs> captor = ArgumentCaptor.forClass(GetPresignedObjectUrlArgs.class);
        verify(minioClient).getPresignedObjectUrl(captor.capture());
        GetPresignedObjectUrlArgs args = captor.getValue();
        assertEquals(
                List.of("attachment; filename=\"anh__dep__.jpg\""),
                List.copyOf(args.extraQueryParams().get("response-content-disposition"))
        );
    }
}
