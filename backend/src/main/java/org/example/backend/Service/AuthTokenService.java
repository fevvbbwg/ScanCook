package org.example.backend.Service;

import org.springframework.stereotype.Service;
import org.springframework.core.env.Environment;
import org.springframework.core.env.Profiles;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.time.Instant;
import java.util.Base64;

@Service
public class AuthTokenService {
    private static final long LIFETIME_SECONDS = 7L * 24 * 60 * 60;
    private final byte[] secret;

    public AuthTokenService(Environment environment) {
        String configured = System.getenv("SCANCOOK_AUTH_SECRET");
        if (configured == null || configured.length() < 32) {
            if (!environment.acceptsProfiles(Profiles.of("local"))) {
                throw new IllegalStateException("SCANCOOK_AUTH_SECRET를 32자 이상으로 설정해 주세요.");
            }
            secret = new byte[32];
            new SecureRandom().nextBytes(secret);
            System.out.println("SCANCOOK_AUTH_SECRET가 없어 재시작 시 만료되는 개발용 인증 키를 사용합니다.");
        } else {
            secret = configured.getBytes(StandardCharsets.UTF_8);
        }
    }

    public String issue(String userID, int version) {
        byte[] nonce = new byte[12];
        new SecureRandom().nextBytes(nonce);
        String payload = userID + "|" + version + "|" + (Instant.now().getEpochSecond() + LIFETIME_SECONDS) + "|"
                + Base64.getUrlEncoder().withoutPadding().encodeToString(nonce);
        String encoded = Base64.getUrlEncoder().withoutPadding()
                .encodeToString(payload.getBytes(StandardCharsets.UTF_8));
        return encoded + "." + Base64.getUrlEncoder().withoutPadding().encodeToString(sign(encoded));
    }

    public Identity verify(String token) {
        if (token == null) return null;
        try {
            String[] parts = token.split("\\.");
            if (parts.length != 2) return null;
            byte[] actual = Base64.getUrlDecoder().decode(parts[1]);
            if (!MessageDigest.isEqual(actual, sign(parts[0]))) return null;
            String payload = new String(Base64.getUrlDecoder().decode(parts[0]), StandardCharsets.UTF_8);
            String[] fields = payload.split("\\|");
            if (fields.length != 4 || fields[0].isBlank()) return null;
            if (Long.parseLong(fields[2]) <= Instant.now().getEpochSecond()) return null;
            return new Identity(fields[0], Integer.parseInt(fields[1]));
        } catch (RuntimeException exception) {
            return null;
        }
    }

    public record Identity(String userID, int version) {}

    private byte[] sign(String payload) {
        try {
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(secret, "HmacSHA256"));
            return mac.doFinal(payload.getBytes(StandardCharsets.UTF_8));
        } catch (Exception exception) {
            throw new IllegalStateException("인증 토큰을 처리할 수 없습니다.", exception);
        }
    }
}
