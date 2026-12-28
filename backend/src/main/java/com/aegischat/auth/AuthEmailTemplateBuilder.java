package com.aegischat.auth;

import jakarta.mail.MessagingException;
import jakarta.mail.internet.MimeMessage;
import java.io.UnsupportedEncodingException;
import java.nio.charset.StandardCharsets;
import java.util.List;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.mail.javamail.MimeMessageHelper;
import org.springframework.web.util.HtmlUtils;

/**
 * Tạo và gửi biểu mẫu email OTP theo phong cách Aegis Ice (HTML + plain-text fallback).
 *
 * <p>Thiết kế dùng bảng HTML kết hợp inline CSS để hiển thị đồng nhất trên Gmail, Outlook và Apple Mail.
 * Mọi giá trị động từ người dùng đều được escape bằng {@link HtmlUtils#htmlEscape(String)} trước khi chèn vào HTML.
 */
final class AuthEmailTemplateBuilder {

    static final String SENDER_DISPLAY_NAME = "AegisChat";

    record RenderedEmail(String subject, String plainText, String htmlBody) {
    }

    private AuthEmailTemplateBuilder() {
    }

    static RenderedEmail buildRegistrationVerification(String displayName, String otp, long ttlMinutes) {
        return render(
                displayName,
                otp,
                ttlMinutes,
                "Mã xác thực tài khoản AegisChat của bạn",
                "Xác thực địa chỉ email",
                "Cảm ơn bạn đã đăng ký tài khoản AegisChat. Hãy nhập mã 6 chữ số bên dưới để hoàn tất kích hoạt tài khoản của bạn.",
                "MÃ XÁC THỰC CỦA BẠN",
                List.of(
                        "Không chia sẻ mã này cho bất kỳ ai.",
                        "Nếu bạn không thực hiện đăng ký tài khoản, bạn có thể bỏ qua email này."
                )
        );
    }

    static RenderedEmail buildPasswordReset(String displayName, String otp, long ttlMinutes) {
        return render(
                displayName,
                otp,
                ttlMinutes,
                "Mã đặt lại mật khẩu AegisChat của bạn",
                "Yêu cầu đặt lại mật khẩu",
                "Chúng tôi nhận được yêu cầu đặt lại mật khẩu cho tài khoản AegisChat của bạn. Hãy nhập mã xác nhận bên dưới để tiếp tục thiết lập mật khẩu mới.",
                "MÃ ĐẶT LẠI MẬT KHẨU",
                List.of(
                        "Không chia sẻ mã này cho bất kỳ ai.",
                        "Sau khi đổi mật khẩu thành công, mọi phiên đăng nhập cũ trên các thiết bị khác sẽ tự động đăng xuất.",
                        "Nếu bạn không gửi yêu cầu này, hãy bỏ qua email này. Tài khoản của bạn vẫn an toàn."
                )
        );
    }

    static void sendHtmlEmail(
            JavaMailSender mailSender,
            String mailFrom,
            String toEmail,
            RenderedEmail email
    ) throws MessagingException, UnsupportedEncodingException {
        MimeMessage mime = mailSender.createMimeMessage();
        MimeMessageHelper helper = new MimeMessageHelper(
                mime,
                MimeMessageHelper.MULTIPART_MODE_MIXED_RELATED,
                StandardCharsets.UTF_8.name()
        );
        helper.setFrom(mailFrom, SENDER_DISPLAY_NAME);
        helper.setTo(toEmail);
        helper.setSubject(email.subject());
        helper.setText(email.plainText(), email.htmlBody());
        mailSender.send(mime);
    }

    private static RenderedEmail render(
            String displayName,
            String otp,
            long ttlMinutes,
            String subject,
            String heading,
            String intro,
            String otpLabel,
            List<String> notes
    ) {
        String safeName = (displayName == null || displayName.isBlank()) ? "bạn" : displayName.trim();
        long safeTtl = Math.max(1L, ttlMinutes);

        String plainText = buildPlainText(safeName, otp, safeTtl, heading, intro, otpLabel, notes);
        String htmlBody = buildHtml(safeName, otp, safeTtl, heading, intro, otpLabel, notes);
        return new RenderedEmail(subject, plainText, htmlBody);
    }

    private static String buildPlainText(
            String safeName,
            String otp,
            long ttlMinutes,
            String heading,
            String intro,
            String otpLabel,
            List<String> notes
    ) {
        StringBuilder sb = new StringBuilder();
        sb.append(heading).append("\n\n");
        sb.append("Xin chào ").append(safeName).append(",\n\n");
        sb.append(intro).append("\n\n");
        sb.append(otpLabel).append(": ").append(otp).append("\n");
        sb.append("Mã có hiệu lực trong ").append(ttlMinutes).append(" phút.\n\n");
        sb.append("Lưu ý bảo mật:\n");
        for (String note : notes) {
            sb.append("- ").append(note).append("\n");
        }
        sb.append("\nTrân trọng,\n");
        sb.append("Đội ngũ AegisChat");
        return sb.toString();
    }

    private static String buildHtml(
            String safeName,
            String otp,
            long ttlMinutes,
            String heading,
            String intro,
            String otpLabel,
            List<String> notes
    ) {
        String escapedName = HtmlUtils.htmlEscape(safeName);
        String escapedOtp = HtmlUtils.htmlEscape(otp == null ? "" : otp.trim());
        String escapedHeading = HtmlUtils.htmlEscape(heading);
        String escapedIntro = HtmlUtils.htmlEscape(intro);
        String escapedOtpLabel = HtmlUtils.htmlEscape(otpLabel);

        StringBuilder noteRows = new StringBuilder();
        for (int i = 0; i < notes.size(); i++) {
            String escapedNote = HtmlUtils.htmlEscape(notes.get(i));
            String paddingBottom = (i == notes.size() - 1) ? "0" : "8px";
            noteRows.append(
                    "<tr>"
                            + "<td valign=\"top\" style=\"width:14px;padding:0 8px " + paddingBottom + " 0;"
                            + "color:#2563EB;font-size:14px;line-height:1.55;\">&bull;</td>"
                            + "<td style=\"padding:0 0 " + paddingBottom + " 0;"
                            + "color:#475569;font-size:13px;line-height:1.55;\">"
                            + escapedNote
                            + "</td>"
                            + "</tr>"
            );
        }

        return "<!DOCTYPE html>"
                + "<html lang=\"vi\">"
                + "<head>"
                + "<meta charset=\"UTF-8\">"
                + "<meta name=\"viewport\" content=\"width=device-width,initial-scale=1.0\">"
                + "<title>" + escapedHeading + "</title>"
                + "</head>"
                + "<body style=\"margin:0;padding:0;background-color:#F4F7FB;"
                + "font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,'Helvetica Neue',Arial,sans-serif;\">"
                + "<table role=\"presentation\" width=\"100%\" cellpadding=\"0\" cellspacing=\"0\" border=\"0\" "
                + "style=\"background-color:#F4F7FB;padding:32px 16px;\">"
                + "<tr>"
                + "<td align=\"center\">"
                + "<table role=\"presentation\" width=\"100%\" cellpadding=\"0\" cellspacing=\"0\" border=\"0\" "
                + "style=\"max-width:560px;background-color:#FFFFFF;border:1px solid #E2E8F0;border-radius:20px;"
                + "overflow:hidden;\">"
                // Tier 1: Brand header
                + "<tr>"
                + "<td style=\"padding:28px 32px 20px 32px;border-bottom:1px solid #F1F5F9;\">"
                + "<table role=\"presentation\" cellpadding=\"0\" cellspacing=\"0\" border=\"0\">"
                + "<tr>"
                + "<td align=\"center\" valign=\"middle\" "
                + "style=\"width:36px;height:36px;background-color:#2563EB;border-radius:10px;"
                + "color:#FFFFFF;font-size:18px;font-weight:700;line-height:36px;text-align:center;\">A</td>"
                + "<td style=\"padding-left:12px;color:#0F172A;font-size:18px;font-weight:700;"
                + "letter-spacing:-0.01em;\">AegisChat</td>"
                + "</tr>"
                + "</table>"
                + "</td>"
                + "</tr>"
                // Tier 2: Heading, greeting, intro
                + "<tr>"
                + "<td style=\"padding:28px 32px 8px 32px;\">"
                + "<h1 style=\"margin:0 0 14px 0;color:#0F172A;font-size:22px;font-weight:700;"
                + "line-height:1.3;letter-spacing:-0.01em;\">" + escapedHeading + "</h1>"
                + "<p style=\"margin:0 0 10px 0;color:#0F172A;font-size:15px;line-height:1.6;\">"
                + "Xin chào <strong>" + escapedName + "</strong>,"
                + "</p>"
                + "<p style=\"margin:0;color:#475569;font-size:15px;line-height:1.6;\">"
                + escapedIntro
                + "</p>"
                + "</td>"
                + "</tr>"
                // Tier 3: OTP box
                + "<tr>"
                + "<td style=\"padding:20px 32px;\">"
                + "<table role=\"presentation\" width=\"100%\" cellpadding=\"0\" cellspacing=\"0\" border=\"0\" "
                + "style=\"background-color:#EFF6FF;border:1px solid #BFDBFE;border-radius:14px;\">"
                + "<tr>"
                + "<td align=\"center\" style=\"padding:22px 16px;\">"
                + "<p style=\"margin:0 0 10px 0;color:#1D4ED8;font-size:11px;font-weight:700;"
                + "letter-spacing:0.12em;text-transform:uppercase;\">" + escapedOtpLabel + "</p>"
                + "<p style=\"margin:0 0 10px 0;color:#1D4ED8;font-size:34px;font-weight:700;"
                + "font-family:'SFMono-Regular',Consolas,'Liberation Mono',Menlo,Courier,monospace;"
                + "letter-spacing:10px;padding-left:10px;line-height:1.2;\">" + escapedOtp + "</p>"
                + "<p style=\"margin:0;color:#475569;font-size:13px;line-height:1.5;\">"
                + "Mã có hiệu lực trong <strong>" + ttlMinutes + " phút</strong>."
                + "</p>"
                + "</td>"
                + "</tr>"
                + "</table>"
                + "</td>"
                + "</tr>"
                // Tier 4: Safety notes box
                + "<tr>"
                + "<td style=\"padding:0 32px 28px 32px;\">"
                + "<table role=\"presentation\" width=\"100%\" cellpadding=\"0\" cellspacing=\"0\" border=\"0\" "
                + "style=\"background-color:#F8FAFC;border:1px solid #E2E8F0;border-radius:12px;\">"
                + "<tr>"
                + "<td style=\"padding:16px 18px;\">"
                + "<p style=\"margin:0 0 10px 0;color:#0F172A;font-size:13px;font-weight:600;\">"
                + "Lưu ý bảo mật"
                + "</p>"
                + "<table role=\"presentation\" width=\"100%\" cellpadding=\"0\" cellspacing=\"0\" border=\"0\">"
                + noteRows
                + "</table>"
                + "</td>"
                + "</tr>"
                + "</table>"
                + "</td>"
                + "</tr>"
                // Footer
                + "<tr>"
                + "<td style=\"padding:18px 32px;background-color:#F8FAFC;border-top:1px solid #E2E8F0;"
                + "text-align:center;\">"
                + "<p style=\"margin:0 0 4px 0;color:#475569;font-size:12px;line-height:1.5;\">"
                + "Email này được gửi tự động từ hệ thống AegisChat."
                + "</p>"
                + "<p style=\"margin:0;color:#94A3B8;font-size:12px;line-height:1.5;\">"
                + "&copy; 2026 AegisChat"
                + "</p>"
                + "</td>"
                + "</tr>"
                + "</table>"
                + "</td>"
                + "</tr>"
                + "</table>"
                + "</body>"
                + "</html>";
    }
}
