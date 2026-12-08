package org.example.backend.Service;

import org.example.backend.Entity.User;
import org.example.backend.Repository.UserRepository;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Service;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.web.client.RestClientException;
import org.springframework.web.client.RestTemplate;

import java.util.Map;
import java.util.UUID;

@Service
public class KakaoLoginService {

    private final UserRepository userRepository;
    private final PasswordService passwords;
    private final RestTemplate restTemplate = createRestTemplate();

    public KakaoLoginService(UserRepository userRepository, PasswordService passwords) {
        this.userRepository = userRepository;
        this.passwords = passwords;
    }

    private RestTemplate createRestTemplate() {
        SimpleClientHttpRequestFactory requestFactory = new SimpleClientHttpRequestFactory();
        requestFactory.setConnectTimeout(3000);
        requestFactory.setReadTimeout(3000);
        return new RestTemplate(requestFactory);
    }

    @SuppressWarnings("unchecked")
    public User login(String accessToken) {
        if (accessToken == null || accessToken.isBlank()) {
            throw new IllegalArgumentException("카카오 액세스 토큰이 필요합니다.");
        }

        HttpHeaders headers = new HttpHeaders();
        headers.setBearerAuth(accessToken);
        headers.setAccept(java.util.List.of(MediaType.APPLICATION_JSON));

        Map<String, Object> profile;
        try {
            profile = restTemplate.exchange(
                    "https://kapi.kakao.com/v2/user/me",
                    HttpMethod.GET,
                    new HttpEntity<>(headers),
                    Map.class
            ).getBody();
        } catch (RestClientException exception) {
            throw new IllegalArgumentException("카카오 토큰을 확인할 수 없습니다.", exception);
        }

        if (profile == null || profile.get("id") == null) {
            throw new IllegalArgumentException("카카오 사용자 정보를 확인할 수 없습니다.");
        }

        String kakaoId = String.valueOf(profile.get("id"));
        String userId = "kakao_" + kakaoId;
        Map<String, Object> properties = profile.get("properties") instanceof Map<?, ?> value
                ? (Map<String, Object>) value : Map.of();
        Map<String, Object> account = profile.get("kakao_account") instanceof Map<?, ?> value
                ? (Map<String, Object>) value : Map.of();

        String nickname = stringValue(properties.get("nickname"));
        if (nickname == null && account.get("profile") instanceof Map<?, ?> value) {
            nickname = stringValue(((Map<String, Object>) value).get("nickname"));
        }
        if (nickname == null || nickname.isBlank()) nickname = "ScanCook 사용자";

        String email = stringValue(account.get("email"));
        if (email == null || email.isBlank()) email = "kakao_" + kakaoId + "@scancook.local";

        User user = userRepository.findByUserID(userId).orElseGet(() -> {
            User created = new User();
            created.setUserID(userId);
            created.setPassword(passwords.hash(UUID.randomUUID().toString()));
            return created;
        });
        user.setUsername(nickname);
        user.setEmail(email);
        return userRepository.save(user);
    }

    private String stringValue(Object value) {
        return value == null ? null : String.valueOf(value);
    }
}
